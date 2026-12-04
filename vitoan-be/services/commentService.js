// ============================================================================
// BÌNH LUẬN BÀI HỌC
// ============================================================================
const Comment = require("../models/Comment");
const { isStaff } = require("../utils/rbac");
const { badRequest, forbidden, notFound } = require("../utils/httpError");
const User = require("../models/User");
const { escapeRegExp } = require("../utils/regex");

const ADMIN_PAGE = 20; // số dòng mỗi trang ở bảng quản trị

// Thông tin người bình luận hiển thị kèm (tên, ảnh, khung, danh hiệu, lớp…).
const AUTHOR = { path: "user", select: "fullName avatarUrl role grade equippedFrame equippedTitle nameColor vipUntil", populate: { path: "grade", select: "name" } };

async function listByLesson(lessonId, { page = 1, limit = 10 }) {
  const [comments, total] = await Promise.all([
    Comment.find({ lesson: lessonId })
      .populate(AUTHOR)
      .sort({ createdAt: -1 })
      .skip((Number(page) - 1) * Number(limit))
      .limit(Number(limit)),
    Comment.countDocuments({ lesson: lessonId }),
  ]);
  return { comments, total };
}

async function createComment(userId, { lesson, text }) {
  if (!text || !text.trim()) throw badRequest("Nội dung bình luận không được để trống");
  const comment = await Comment.create({ lesson, user: userId, text: text.trim() });
  await comment.populate(AUTHOR);
  return comment;
}

async function toggleLike(userId, commentId) {
  const comment = await Comment.findById(commentId);
  if (!comment) throw notFound("Không tìm thấy bình luận");
  const idx = comment.likes.findIndex((id) => id.toString() === userId.toString());
  if (idx >= 0) comment.likes.splice(idx, 1);
  else comment.likes.push(userId);
  await comment.save();
  return { likeCount: comment.likes.length, liked: idx < 0 };
}

// Chỉ chủ bình luận hoặc admin được xoá.
async function removeComment(user, commentId) {
  const comment = await Comment.findById(commentId);
  if (!comment) throw notFound("Không tìm thấy bình luận");
  if (comment.user.toString() !== user._id.toString() && !isStaff(user)) throw forbidden("Không có quyền xoá bình luận này");
  await comment.deleteOne();
  return null;
}

// ----- Quản trị -----
// Danh sách bình luận có tìm theo nội dung hoặc tên người viết, phân trang.
async function adminList({ q, page: pageInput }) {
  const page = Math.max(1, Number(pageInput) || 1);
  const filter = {};
  if (q) {
    const re = new RegExp(escapeRegExp(q.trim()), "i");
    const users = await User.find({ $or: [{ fullName: re }, { username: re }] }).select("_id").limit(200).lean();
    filter.$or = [{ text: re }, { user: { $in: users.map((u) => u._id) } }];
  }
  const [items, total] = await Promise.all([
    Comment.find(filter).sort({ createdAt: -1 }).skip((page - 1) * ADMIN_PAGE).limit(ADMIN_PAGE).populate("user", "fullName username avatarUrl").populate("lesson", "title").lean(),
    Comment.countDocuments(filter),
  ]);
  return { items: items.map((c) => ({ ...c, likeCount: (c.likes || []).length, likes: undefined })), total, pages: Math.max(1, Math.ceil(total / ADMIN_PAGE)) };
}

async function bulkDelete(ids) {
  const r = await Comment.deleteMany({ _id: { $in: Array.isArray(ids) ? ids : [] } });
  return { deleted: r.deletedCount };
}

module.exports = { adminList, bulkDelete, listByLesson, createComment, toggleLike, removeComment };
