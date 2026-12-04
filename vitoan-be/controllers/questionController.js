// Controller câu hỏi: nhận request → gọi service → trả JSON.
//   questionService      – phía học sinh (lấy câu của bài, kiểm tra một câu)
//   questionBankService  – ngân hàng câu hỏi của admin
const questionService = require("../services/questionService");
const bank = require("../services/questionBankService");
const handle = require("../utils/asyncHandler");

// ----- Học sinh -----
// GET /questions/lesson/:lessonId – câu của bài (đã giấu đáp án)
const listByLesson = handle(async (req, res) => {
  res.json({ success: true, data: await questionService.listByLesson(req.user, req.params.lessonId) });
});

// POST /questions/:id/check – bấm "Kiểm tra"
const checkAnswer = handle(async (req, res) => {
  res.json({ success: true, data: await questionService.checkAnswer(req.user, req.params.id, req.body) });
});

// ----- Quản trị -----
const list = handle(async (req, res) => {
  res.json({ success: true, ...(await bank.listQuestions(req.query)) });
});

const tree = handle(async (req, res) => {
  res.json({ success: true, ...(await bank.questionTree(req.query.grade)) });
});

const bulk = handle(async (req, res) => {
  res.json({ success: true, data: await bank.bulkUpdate(req.body) });
});

// AI soạn câu: lỗi dịch vụ AI trả nguyên thông báo; AI trả sai định dạng → 502.
async function aiGenerate(req, res, next) {
  try {
    res.json({ success: true, data: await bank.aiGenerate(req.body) });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
    if (err instanceof SyntaxError) return res.status(502).json({ success: false, message: "AI trả về dữ liệu không hợp lệ, thử lại nhé" });
    next(err);
  }
}

const create = handle(async (req, res) => {
  res.status(201).json({ success: true, data: await bank.createQuestion(req.body) });
});

const update = handle(async (req, res) => {
  res.json({ success: true, data: await bank.updateQuestion(req.params.id, req.body) });
});

const remove = handle(async (req, res) => {
  res.json({ success: true, data: await bank.removeQuestion(req.params.id) });
});

const exportQuestions = handle(async (req, res) => {
  res.json({ success: true, data: await bank.exportQuestions(req.query) });
});

const importMany = handle(async (req, res) => {
  res.status(201).json({ success: true, data: await bank.importQuestions(req.body.questions) });
});

module.exports = { tree, bulk, list, listByLesson, aiGenerate, checkAnswer, create, update, remove, importMany, exportQuestions };
