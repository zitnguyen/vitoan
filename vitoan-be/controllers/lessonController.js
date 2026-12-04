// Controller bài học: nhận request → gọi lessonService → trả JSON.
const lessonService = require("../services/lessonService");
const handle = require("../utils/asyncHandler");

// GET /lessons – danh sách bài
const list = handle(async (req, res) => {
  res.json({ success: true, data: await lessonService.listLessons(req.user, req.query) });
});

// GET /lessons/:id – mở một bài
const getOne = handle(async (req, res) => {
  res.json({ success: true, data: await lessonService.getLesson(req.user, req.params.id, req.query) });
});

// POST /lessons/:id/like – thích / bỏ thích
const toggleLike = handle(async (req, res) => {
  res.json({ success: true, data: await lessonService.toggleLike(req.user._id, req.params.id) });
});

// ----- Quản trị -----
const create = handle(async (req, res) => {
  res.status(201).json({ success: true, data: await lessonService.createLesson(req.body) });
});

const update = handle(async (req, res) => {
  res.json({ success: true, data: await lessonService.updateLesson(req.params.id, req.body) });
});

const remove = handle(async (req, res) => {
  res.json({ success: true, data: await lessonService.removeLesson(req.params.id) });
});

const exportLessons = handle(async (req, res) => {
  res.json({ success: true, data: await lessonService.exportLessons(req.query) });
});

const importLessons = handle(async (req, res) => {
  res.status(201).json({ success: true, data: await lessonService.importLessons(req.body) });
});

module.exports = { list, getOne, toggleLike, create, update, remove, exportLessons, importLessons };
