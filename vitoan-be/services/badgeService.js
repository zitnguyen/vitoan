// ============================================================================
// HUY HIỆU & CHUỖI NGÀY HỌC
// ============================================================================
const Attempt = require("../models/Attempt");
const CheckIn = require("../models/CheckIn");
const Badge = require("../models/Badge");
const StudentBadge = require("../models/StudentBadge");
const User = require("../models/User");
const RewardRedemption = require("../models/RewardRedemption");
const { passedLessonIds } = require("./learningService");
const { vnDayKey, prevDayKey } = require("../utils/vnDate");
const { isStaff } = require("../utils/rbac");
const { badRequest, notFound, conflict } = require("../utils/httpError");

// Chuỗi ngày học liên tiếp: gộp ngày có làm bài + ngày có điểm danh, đếm lùi từ hôm nay
// (hôm nay chưa học thì đếm từ hôm qua để không mất chuỗi giữa ngày).
async function computeStreak(studentId) {
  const [attempts, checkIns] = await Promise.all([
    Attempt.find({ student: studentId }).select("createdAt").lean(),
    CheckIn.find({ student: studentId }).select("dayKey").lean(),
  ]);
  const days = new Set([...attempts.map((a) => vnDayKey(a.createdAt)), ...checkIns.map((c) => c.dayKey)]);
  let key = vnDayKey(new Date());
  if (!days.has(key)) key = prevDayKey(key);
  let streak = 0;
  while (days.has(key)) {
    streak += 1;
    key = prevDayKey(key);
  }
  return streak;
}

// Điểm tích luỹ = điểm đang có + điểm đã tiêu để đổi quà (đơn bị huỷ đã được hoàn lại).
async function earnedPoints(studentId) {
  const [user, spent] = await Promise.all([
    User.findById(studentId).select("points").lean(),
    RewardRedemption.find({ student: studentId, status: { $ne: "cancelled" } }).select("pointsSpent").lean(),
  ]);
  return (user?.points || 0) + spent.reduce((sum, r) => sum + (r.pointsSpent || 0), 0);
}

// Bốn chỉ số để xét huy hiệu.
async function computeBadgeStats(studentId) {
  const [passedLessons, perfectCount, streak, points] = await Promise.all([
    passedLessonIds(studentId), // bài đã học xong (đạt PASS_PERCENT hoặc admin đánh dấu)
    Attempt.countDocuments({ student: studentId, $expr: { $eq: ["$score", "$totalQuestions"] } }), // số lần đạt tuyệt đối
    computeStreak(studentId),
    earnedPoints(studentId),
  ]);
  return { lessons_completed: passedLessons.length, perfect_score: perfectCount, streak, points_reached: points };
}

// Sau mỗi lần nộp bài: trao các huy hiệu vừa đủ điều kiện, trả về danh sách huy hiệu mới.
async function checkAndAwardBadges(studentId) {
  const badges = await Badge.find({ isActive: true });
  if (badges.length === 0) return [];
  const owned = new Set((await StudentBadge.find({ student: studentId }).select("badge")).map((sb) => String(sb.badge)));
  const candidates = badges.filter((b) => !owned.has(String(b._id)));
  if (candidates.length === 0) return [];

  const stats = await computeBadgeStats(studentId);
  const awarded = [];
  for (const badge of candidates) {
    if ((stats[badge.conditionType] ?? 0) >= badge.conditionValue) {
      await StudentBadge.create({ student: studentId, badge: badge._id }); // index unique nên không trao trùng
      awarded.push(badge);
    }
  }
  return awarded;
}


// Trang Thành tích: trao huy hiệu vừa đủ điều kiện rồi trả về các chỉ số.
async function refreshBadgeStats(studentId) {
  await checkAndAwardBadges(studentId);
  return computeBadgeStats(studentId);
}

// ----- Trang huy hiệu & quản trị -----

// Danh sách huy hiệu; admin thấy cả huy hiệu tắt và số học sinh đã đạt.
async function listBadges(user) {
  const admin = isStaff(user);
  const badges = await Badge.find(admin ? {} : { isActive: true }).sort({ createdAt: -1 });
  if (!admin) return badges;
  const counts = await StudentBadge.aggregate([{ $group: { _id: "$badge", n: { $sum: 1 } } }]);
  const byBadge = new Map(counts.map((c) => [String(c._id), c.n]));
  return badges.map((b) => ({ ...b.toObject(), earnedCount: byBadge.get(String(b._id)) || 0 }));
}

const myBadges = (studentId) => StudentBadge.find({ student: studentId }).populate("badge").sort({ achievedAt: -1 });
const createBadge = (body) => Badge.create(body);

async function updateBadge(id, body) {
  const badge = await Badge.findByIdAndUpdate(id, body, { returnDocument: "after", runValidators: true });
  if (!badge) throw notFound("Không tìm thấy huy hiệu");
  return badge;
}

async function removeBadge(id) {
  await Badge.findByIdAndDelete(id);
  await StudentBadge.deleteMany({ badge: id });
  return null;
}

// Admin trao huy hiệu thủ công cho một học sinh.
async function awardBadge(badgeId, studentId) {
  if (!studentId) throw badRequest("Thiếu mã học sinh");
  const badge = await Badge.findById(badgeId);
  if (!badge) throw notFound("Không tìm thấy huy hiệu");
  if (await StudentBadge.findOne({ student: studentId, badge: badge._id })) throw conflict("Học sinh đã có huy hiệu này");
  return StudentBadge.create({ student: studentId, badge: badge._id });
}

module.exports = { computeStreak, computeBadgeStats, refreshBadgeStats, checkAndAwardBadges, listBadges, myBadges, createBadge, updateBadge, removeBadge, awardBadge };
