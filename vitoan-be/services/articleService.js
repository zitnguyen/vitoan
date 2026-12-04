// ============================================================================
// TIN TỨC: danh sách, đọc bài, quản trị, lấy tin từ báo (RSS).
// ============================================================================
const mongoose = require("mongoose");
const Article = require("../models/Article");
const { FEEDS, fetchFeed } = require("./newsFeeds");
const { isStaff } = require("../utils/rbac");
const { escapeRegExp } = require("../utils/regex");
const { HttpError, notFound, conflict } = require("../utils/httpError");

const EDITABLE = ["title", "summary", "content", "imageUrl", "category", "sourceName", "sourceUrl", "publishedAt", "isPublished", "isFeatured"];
const PAGE_SIZE_DEFAULT = 12;
const PAGE_SIZE_MAX = 50;
const RELATED_LIMIT = 4;
const IMPORT_MAX = 50;
const DUPLICATE_MESSAGE = "Bài gốc này đã có trong trang tin";
const isHttpUrl = (s) => /^https?:\/\//.test(s || "");

// Chỉ nhận các trường được phép sửa.
function pick(body) {
  const data = {};
  for (const k of EDITABLE) if (body[k] !== undefined) data[k] = body[k];
  if (data.sourceUrl === "") data.sourceUrl = undefined;
  return data;
}

// Trùng link bài gốc (index unique sourceUrl) → 409.
async function guardDuplicate(promise) {
  try {
    return await promise;
  } catch (err) {
    if (err.code === 11000) throw conflict(DUPLICATE_MESSAGE);
    throw err;
  }
}

// Danh sách: công khai chỉ bài đã đăng; admin (?all=1) thấy cả bài ẩn.
async function listArticles(user, query) {
  const admin = isStaff(user) && query.all === "1";
  const filter = admin ? {} : { isPublished: true };
  if (query.category) filter.category = query.category;
  if (query.source) filter.sourceName = query.source;
  if (query.q) filter.title = { $regex: escapeRegExp(String(query.q).trim()), $options: "i" };
  const limit = Math.min(Number(query.limit) || PAGE_SIZE_DEFAULT, PAGE_SIZE_MAX);
  const page = Math.max(Number(query.page) || 1, 1);
  const [items, total, sources] = await Promise.all([
    Article.find(filter).select("-content").sort({ isFeatured: -1, publishedAt: -1 }).skip((page - 1) * limit).limit(limit),
    Article.countDocuments(filter),
    Article.distinct("sourceName", admin ? {} : { isPublished: true }),
  ]);
  return { items, total, page, limit, sources: sources.filter(Boolean) };
}

// Đọc một bài: tăng lượt xem, kèm vài bài cùng chuyên mục.
async function getArticle(user, id) {
  if (!mongoose.isValidObjectId(id)) throw notFound("Không tìm thấy bài viết");
  const article = await Article.findOneAndUpdate({ _id: id, ...(isStaff(user) ? {} : { isPublished: true }) }, { $inc: { viewCount: 1 } }, { new: true });
  if (!article) throw notFound("Không tìm thấy bài viết");
  const related = await Article.find({ _id: { $ne: article._id }, isPublished: true, category: article.category }).select("-content").sort({ publishedAt: -1 }).limit(RELATED_LIMIT);
  return { article, related };
}

const createArticle = (body) => guardDuplicate(Article.create(pick(body)));

async function updateArticle(id, body) {
  const unset = body.sourceUrl === "" ? { $unset: { sourceUrl: 1 } } : {};
  const article = await guardDuplicate(Article.findByIdAndUpdate(id, { $set: pick(body), ...unset }, { new: true, runValidators: true }));
  if (!article) throw notFound("Không tìm thấy bài viết");
  return article;
}

const removeArticle = (id) => Article.findByIdAndDelete(id);

// Các nguồn báo có thể lấy tin.
const listFeeds = () => Object.entries(FEEDS).map(([key, f]) => ({ key, name: f.name, url: f.url }));

// Xem trước tin mới của một nguồn, đánh dấu tin đã nhập. Lỗi đọc nguồn → 502.
async function previewFeed(key) {
  let items;
  try {
    items = await fetchFeed(key);
    const have = new Set((await Article.find({ sourceUrl: { $in: items.map((i) => i.sourceUrl) } }).select("sourceUrl")).map((e) => e.sourceUrl));
    return items.map((i) => ({ ...i, imported: have.has(i.sourceUrl) }));
  } catch (err) {
    throw new HttpError(502, err.message || "Không đọc được nguồn tin");
  }
}

// Nhập tin đã chọn; tin trùng link thì bỏ qua (upsert $setOnInsert).
async function importItems(rawItems, category = "giao-duc") {
  const items = Array.isArray(rawItems) ? rawItems.slice(0, IMPORT_MAX) : [];
  let added = 0;
  for (const it of items) {
    if (!it?.title || !isHttpUrl(it.sourceUrl)) continue;
    const r = await Article.updateOne(
      { sourceUrl: it.sourceUrl },
      {
        $setOnInsert: {
          title: String(it.title).slice(0, 300),
          summary: String(it.summary || "").slice(0, 600),
          imageUrl: isHttpUrl(it.imageUrl) ? it.imageUrl : "",
          sourceName: String(it.sourceName || "").slice(0, 100),
          sourceUrl: it.sourceUrl,
          publishedAt: it.publishedAt ? new Date(it.publishedAt) : new Date(),
          category,
          isPublished: true,
        },
      },
      { upsert: true },
    );
    if (r.upsertedCount) added++;
  }
  return { added, skipped: items.length - added };
}

module.exports = { listArticles, getArticle, createArticle, updateArticle, removeArticle, listFeeds, previewFeed, importItems };
