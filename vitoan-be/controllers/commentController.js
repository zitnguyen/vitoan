// Controller bình luận: nhận request → gọi commentService → trả JSON.
const commentService = require("../services/commentService");
const handle = require("../utils/asyncHandler");

const listByLesson = handle(async (req, res) => {
  const { comments, total } = await commentService.listByLesson(req.params.lessonId, req.query);
  res.json({ success: true, data: comments, total });
});

const create = handle(async (req, res) => {
  res.status(201).json({ success: true, data: await commentService.createComment(req.user._id, req.body) });
});

const toggleLike = handle(async (req, res) => {
  res.json({ success: true, data: await commentService.toggleLike(req.user._id, req.params.id) });
});

const remove = handle(async (req, res) => {
  res.json({ success: true, data: await commentService.removeComment(req.user, req.params.id) });
});

module.exports = { listByLesson, create, toggleLike, remove };
