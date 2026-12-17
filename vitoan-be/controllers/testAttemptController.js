// Controller làm bài kiểm tra: nhận request → gọi testAttemptService → trả JSON.
const testAttemptService = require("../services/testAttemptService");
const handle = require("../utils/asyncHandler");
const { readyMissionsSafely } = require("../services/missionService");

// POST /test-attempts – nộp bài kiểm tra
const submit = handle(async (req, res) => {
  const { attempt, ...rest } = await testAttemptService.submitTest(req.user, req.body);
  const missionsReady = await readyMissionsSafely(req.user._id);
  res.status(201).json({ success: true, data: attempt, ...rest, missionsReady });
});

// GET /test-attempts/:id – trang kết quả
const getOne = handle(async (req, res) => {
  res.json({ success: true, data: await testAttemptService.getTestAttempt(req.user, req.params.id) });
});

// GET /test-attempts/me – lịch sử làm bài kiểm tra
const myHistory = handle(async (req, res) => {
  const { attempts, total } = await testAttemptService.myHistory(req.user._id, req.query.test);
  res.json({ success: true, data: attempts, total });
});

// POST /test-attempts/:id/ai-review – nhận xét AI (lỗi từ dịch vụ AI trả nguyên thông báo)
async function aiReview(req, res, next) {
  try {
    res.json({ success: true, data: await testAttemptService.aiReview(req.user, req.params.id) });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
    next(err);
  }
}

module.exports = { submit, getOne, myHistory, aiReview };
