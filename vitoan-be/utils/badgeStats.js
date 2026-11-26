const Attempt = require("../models/Attempt");
const CheckIn = require("../models/CheckIn");
const { passedLessonIds } = require("./progress");
const { vnDayKey, prevDayKey } = require("./checkin");

const dayKey = (date) => vnDayKey(date);

async function computeStreak(studentId) {
  const [attempts, checkIns] = await Promise.all([
    Attempt.find({ student: studentId }).select("createdAt").lean(),
    CheckIn.find({ student: studentId }).select("dayKey").lean(),
  ]);
  const days = new Set([...attempts.map((a) => dayKey(a.createdAt)), ...checkIns.map((c) => c.dayKey)]);
  let key = dayKey(new Date());
  if (!days.has(key)) key = prevDayKey(key);
  let streak = 0;
  while (days.has(key)) {
    streak += 1;
    key = prevDayKey(key);
  }
  return streak;
}

async function computeBadgeStats(studentId) {
  const [distinctLessons, perfectCount, streak] = await Promise.all([
    // "Hoàn thành" bài học = đạt điều kiện (>= PASS_PERCENT), không chỉ là đã làm bài.
    passedLessonIds(studentId),
    Attempt.countDocuments({ student: studentId, $expr: { $eq: ["$score", "$totalQuestions"] } }),
    computeStreak(studentId),
  ]);
  return {
    lessons_completed: distinctLessons.length,
    perfect_score: perfectCount,
    streak,
  };
}

module.exports = { computeStreak, computeBadgeStats };
