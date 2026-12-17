// Controller luyện tập & tiến độ học: nhận request → gọi service → trả JSON.
// Nghiệp vụ nằm ở: practiceService (nộp bài, làm dở), learningService (tiến độ bài học), studyStatsService (thống kê).
const practiceService = require("../services/practiceService");
const learningService = require("../services/learningService");
const studyStatsService = require("../services/studyStatsService");
const handle = require("../utils/asyncHandler");
const { readyMissionsSafely } = require("../services/missionService");

const PASS_PERCENT = learningService.PASS_PERCENT;

// ----- Nộp bài & kết quả -----
const submit = handle(async (req, res) => {
  const { attempt, ...rest } = await practiceService.submitPractice(req.user, req.body);
  const missionsReady = await readyMissionsSafely(req.user._id);
  res.status(201).json({ success: true, data: attempt, ...rest, missionsReady });
});

const submitGuest = handle(async (req, res) => {
  res.status(201).json({ success: true, data: await practiceService.submitGuest(req.body) });
});

const getOne = handle(async (req, res) => {
  res.json({ success: true, data: await practiceService.getAttempt(req.user, req.params.id) });
});

const getRecord = handle(async (req, res) => {
  res.json({ success: true, data: await practiceService.getRecord(req.user._id, req.query) });
});

// ----- Bài làm dở -----
const getProgress = handle(async (req, res) => {
  res.json({ success: true, data: await practiceService.getProgress(req.user._id, req.query) });
});

const saveProgress = handle(async (req, res) => {
  res.json({ success: true, data: await practiceService.saveProgress(req.user._id, req.body) });
});

const clearProgress = handle(async (req, res) => {
  res.json({ success: true, data: await practiceService.clearProgress(req.user._id, req.query) });
});

const myProgressList = handle(async (req, res) => {
  res.json({ success: true, data: await practiceService.myProgressList(req.user) });
});

// ----- Tiến độ bài học -----
const completedLessons = handle(async (req, res) => {
  res.json({ success: true, data: await learningService.passedLessonIds(req.user._id), passPercent: PASS_PERCENT });
});

const lessonStatus = handle(async (req, res) => {
  res.json({ success: true, data: await learningService.lessonStatus(req.user._id, req.query.chapter), passPercent: PASS_PERCENT });
});

const getLearning = handle(async (req, res) => {
  res.json({ success: true, data: await learningService.getLearning(req.user._id, req.query.lesson) });
});

const saveLearning = handle(async (req, res) => {
  res.json({ success: true, data: await learningService.saveLearning(req.user._id, req.body) });
});

// ----- Thống kê -----
const myHistory = handle(async (req, res) => {
  const { attempts, total } = await studyStatsService.myHistory(req.user._id);
  res.json({ success: true, data: attempts, total });
});

const historyList = handle(async (req, res) => {
  const { subject, kind, range, page, limit } = req.query;
  res.json({ success: true, data: await studyStatsService.history(req.user._id, { subject: subject || "", kind, range, page, limit }) });
});

const stats = handle(async (req, res) => {
  res.json({ success: true, data: await studyStatsService.stats(req.user._id, req.query.subject || "", req.query.range || "all") });
});

const myWeakKnowledge = handle(async (req, res) => {
  res.json({ success: true, data: await studyStatsService.myWeakKnowledge(req.user._id, req.query.subject) });
});

// Nhận xét AI: lỗi từ dịch vụ AI (statusCode) trả nguyên thông báo cho học sinh.
// POST /attempts/:id/ai-review – nhận xét AI (lỗi từ dịch vụ AI trả nguyên thông báo)
async function aiReview(req, res, next) {
  try {
    res.json({ success: true, data: await practiceService.aiReview(req.user, req.params.id) });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
    next(err);
  }
}

module.exports = {
  aiReview,
  submit,
  submitGuest,
  getOne,
  myHistory,
  historyList,
  completedLessons,
  lessonStatus,
  stats,
  getProgress,
  saveProgress,
  clearProgress,
  myProgressList,
  myWeakKnowledge,
  getRecord,
  getLearning,
  saveLearning,
};
