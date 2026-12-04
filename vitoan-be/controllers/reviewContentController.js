// Controller lý thuyết bài học: nhận request → gọi reviewContentService → trả JSON.
const reviewContentService = require("../services/reviewContentService");
const handle = require("../utils/asyncHandler");

const list = handle(async (req, res) => res.json({ success: true, data: await reviewContentService.listByLessons(req.query) }));
const getByLesson = handle(async (req, res) => res.json({ success: true, data: await reviewContentService.getByLesson(req.user, req.params.lessonId) }));

// AI soạn lý thuyết: lỗi dịch vụ AI trả nguyên thông báo; AI trả sai định dạng → 502.
async function aiGenerate(req, res, next) {
  try {
    res.json({ success: true, data: await reviewContentService.aiGenerate(req.body.lessonId) });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
    if (err instanceof SyntaxError) return res.status(502).json({ success: false, message: "AI trả về dữ liệu không hợp lệ, thử lại nhé" });
    next(err);
  }
}

const create = handle(async (req, res) => res.status(201).json({ success: true, data: await reviewContentService.createReview(req.body) }));
const update = handle(async (req, res) => res.json({ success: true, data: await reviewContentService.updateReview(req.params.id, req.body) }));
const remove = handle(async (req, res) => res.json({ success: true, data: await reviewContentService.removeReview(req.params.id) }));

module.exports = { list, getByLesson, aiGenerate, create, update, remove };
