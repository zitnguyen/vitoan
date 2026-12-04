// ============================================================================
// ĐIỂM DANH NHẬN QUÀ – vòng 7 ngày
// ============================================================================
const CheckIn = require("../models/CheckIn");
const User = require("../models/User");
const { conflict } = require("../utils/httpError");
const { vnDayKey, prevDayKey } = require("../utils/vnDate");
const { computeStreak } = require("./badgeService");

const CHECKIN_REWARDS = [5, 5, 10, 10, 15, 15, 30]; // điểm thưởng ngày 1 → 7, hết 7 ngày quay lại
const ALREADY_MESSAGE = "Hôm nay em đã điểm danh rồi, mai quay lại nhé!";

// Thưởng theo chuỗi: phần tử thứ (chuỗi − 1) chia lấy dư 7.
const rewardForStreak = (streak) =>
  CHECKIN_REWARDS[(Math.max(1, streak) - 1) % CHECKIN_REWARDS.length];

async function bestCheckInStreak(studentId) {
  const best = await CheckIn.findOne({ student: studentId })
    .sort({ streak: -1 })
    .select("streak")
    .lean();
  return best?.streak || 0;
}

// Trạng thái thẻ điểm danh: hôm nay đã điểm danh chưa, chuỗi, ô nào là "Hôm nay".
async function checkInStatus(studentId, now = new Date()) {
  const today = vnDayKey(now);
  const [last, bestStreak, totalDays, activeStreak] = await Promise.all([
    CheckIn.findOne({ student: studentId }).sort({ dayKey: -1 }).lean(),
    bestCheckInStreak(studentId),
    CheckIn.countDocuments({ student: studentId }),
    computeStreak(studentId), // ngọn lửa: chuỗi ngày học (điểm danh hoặc làm bài)
  ]);
  const checkedToday = last?.dayKey === today;
  const streak =
    checkedToday || last?.dayKey === prevDayKey(today) ? last.streak : 0; // chuỗi còn giữ nếu lần cuối là hôm nay/hôm qua
  const todayStreak = checkedToday ? streak : streak + 1; // chuỗi sau khi điểm danh hôm nay
  return {
    today,
    checkedToday,
    streak,
    activeStreak,
    bestStreak,
    totalDays,
    todayReward: checkedToday
      ? last.rewardPoints
      : rewardForStreak(todayStreak),
    cycleDay: ((todayStreak - 1) % CHECKIN_REWARDS.length) + 1, // hôm nay là ngày mấy trong vòng 7 ngày
    rewards: CHECKIN_REWARDS,
  };
}

// Bấm "Điểm danh": tính chuỗi, lưu bản ghi, cộng điểm.
async function checkIn(studentId) {
  const today = vnDayKey(); // ngày lấy từ đồng hồ server, không lấy từ máy học sinh
  const last = await CheckIn.findOne({ student: studentId })
    .sort({ dayKey: -1 })
    .lean();
  if (last?.dayKey === today) throw conflict(ALREADY_MESSAGE);

  const streak = last?.dayKey === prevDayKey(today) ? last.streak + 1 : 1; // hôm qua có điểm danh → +1, không thì về 1
  const rewardPoints = rewardForStreak(streak);
  try {
    await CheckIn.create({
      student: studentId,
      dayKey: today,
      streak,
      rewardPoints,
    });
  } catch (err) {
    // 2 lần bấm cùng lúc: index unique (student, dayKey) chỉ cho 1 bản ghi
    if (err.code === 11000) throw conflict(ALREADY_MESSAGE);
    throw err;
  }
  const user = await User.findByIdAndUpdate(
    studentId,
    { $inc: { points: rewardPoints } },
    { returnDocument: "after" },
  ); // cộng điểm nguyên tử
  return {
    rewardPoints,
    streak,
    points: user.points,
    status: await checkInStatus(studentId),
  };
}

module.exports = { CHECKIN_REWARDS, rewardForStreak, checkInStatus, checkIn };
