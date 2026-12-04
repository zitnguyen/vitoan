// Controller tin tức: nhận request → gọi articleService → trả JSON.
const articleService = require("../services/articleService");
const handle = require("../utils/asyncHandler");

// GET /articles
const list = handle(async (req, res) => {
  const { items, ...rest } = await articleService.listArticles(req.user, req.query);
  res.json({ success: true, data: items, ...rest });
});

// GET /articles/:id
const getOne = handle(async (req, res) => {
  const { article, related } = await articleService.getArticle(req.user, req.params.id);
  res.json({ success: true, data: article, related });
});

// ----- Quản trị -----
const create = handle(async (req, res) => res.status(201).json({ success: true, data: await articleService.createArticle(req.body) }));
const update = handle(async (req, res) => res.json({ success: true, data: await articleService.updateArticle(req.params.id, req.body) }));
const remove = handle(async (req, res) => {
  await articleService.removeArticle(req.params.id);
  res.json({ success: true });
});

// GET /articles/feeds – các nguồn báo
const feeds = (req, res) => res.json({ success: true, data: articleService.listFeeds() });
// GET /articles/feeds/:key – xem trước tin của một nguồn
const previewFeed = handle(async (req, res) => res.json({ success: true, data: await articleService.previewFeed(req.params.key) }));
// POST /articles/import – nhập tin đã chọn
const importItems = handle(async (req, res) => res.json({ success: true, ...(await articleService.importItems(req.body.items, req.body.category || undefined)) }));

module.exports = { list, getOne, create, update, remove, feeds, previewFeed, importItems };
