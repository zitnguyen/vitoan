// Controller bộ luyện tập: nhận request → gọi practiceSetService → trả JSON.
const practiceSetService = require("../services/practiceSetService");
const handle = require("../utils/asyncHandler");

// GET /practice-sets/lesson/:lessonId – các bộ luyện tập của một bài
const listByLesson = handle(async (req, res) => {
  res.json({ success: true, data: await practiceSetService.listByLesson(req.user, req.params.lessonId) });
});

// GET /practice-sets/:id – mở một bộ để làm
const getOne = handle(async (req, res) => {
  res.json({ success: true, data: await practiceSetService.getSet(req.user, req.params.id) });
});

// ----- Quản trị -----
const list = handle(async (req, res) => {
  res.json({ success: true, data: await practiceSetService.listSets(req.query) });
});

const create = handle(async (req, res) => {
  res.status(201).json({ success: true, data: await practiceSetService.createSet(req.body) });
});

const update = handle(async (req, res) => {
  res.json({ success: true, data: await practiceSetService.updateSet(req.params.id, req.body) });
});

const remove = handle(async (req, res) => {
  res.json({ success: true, data: await practiceSetService.removeSet(req.params.id) });
});

const exportSets = handle(async (req, res) => {
  res.json({ success: true, data: await practiceSetService.exportSets(req.query.lesson) });
});

const importSets = handle(async (req, res) => {
  res.status(201).json({ success: true, data: await practiceSetService.importSets(req.body) });
});

module.exports = { list, listByLesson, getOne, create, update, remove, exportSets, importSets };
