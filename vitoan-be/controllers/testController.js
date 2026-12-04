// Controller đề kiểm tra: nhận request → gọi testService → trả JSON.
const testService = require("../services/testService");
const handle = require("../utils/asyncHandler");

// GET /tests – danh sách đề
const list = handle(async (req, res) => {
  res.json({ success: true, data: await testService.listTests(req.user, req.query) });
});

// GET /tests/:id – mở đề (học sinh chưa học đủ bài → 403 kèm danh sách bài còn thiếu)
const getOne = handle(async (req, res) => {
  res.json({ success: true, data: await testService.getTest(req.user, req.params.id) });
});

// ----- Quản trị -----
const create = handle(async (req, res) => {
  res.status(201).json({ success: true, data: await testService.createTest(req.body) });
});

const update = handle(async (req, res) => {
  res.json({ success: true, data: await testService.updateTest(req.params.id, req.body) });
});

const remove = handle(async (req, res) => {
  res.json({ success: true, data: await testService.removeTest(req.params.id) });
});

const duplicate = handle(async (req, res) => {
  res.status(201).json({ success: true, data: await testService.duplicateTest(req.params.id) });
});

module.exports = { list, getOne, create, update, remove, duplicate };
