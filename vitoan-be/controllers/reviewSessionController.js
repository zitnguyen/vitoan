// Controller ôn lại câu sai: nhận request → gọi reviewService → trả JSON.
const reviewService = require("../services/reviewService");
const handle = require("../utils/asyncHandler");

// GET /practice-review/summary
const summary = handle(async (req, res) => res.json({ success: true, data: await reviewService.summary(req.user._id) }));
// POST /practice-review/session – mọi câu cần ôn (hoặc của một bài, hoặc của một môn)
const session = handle(async (req, res) => res.json({ success: true, data: await reviewService.startSession(req.user._id, req.body?.lesson, req.body?.subject) }));
// POST /practice-review/answer
const answer = handle(async (req, res) => res.json({ success: true, data: await reviewService.answer(req.user._id, req.body) }));

module.exports = { summary, session, answer };
