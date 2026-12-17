// ============================================================================
// NHIỆM VỤ NGÀY / TUẦN: tiến độ được ĐẾM LẠI từ dữ liệu gốc, không lưu riêng.
// ============================================================================
const Mission = require("../models/Mission");
const MissionClaim = require("../models/MissionClaim");
const Attempt = require("../models/Attempt");
const TestAttempt = require("../models/TestAttempt");
const CheckIn = require("../models/CheckIn");
const User = require("../models/User");
const Notification = require("../models/Notification");
const { badRequest, notFound, conflict } = require("../utils/httpError");
const { vnDayKey } = require("../utils/vnDate");
const { isStaff } = require("../utils/rbac");

const dayKey = (date) => new Date(date).toISOString().slice(0, 10);

// 0 giờ thứ Hai của tuần chứa `date` (theo giờ máy chủ).
function startOfWeek(date) {
  const d = new Date(date);
  const day = (d.getDay() + 6) % 7; // 0 = Thứ Hai
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - day);
  return d;
}

// Kỳ của nhiệm vụ: ngày (0 giờ hôm nay → 0 giờ mai) hoặc tuần (thứ Hai → thứ Hai sau).
// periodKey là mã kỳ: nhận thưởng gắn với mã này, sang kỳ mới thì nhận lại được.
function getPeriodRange(type, now = new Date()) {
  if (type === "weekly") {
    const start = startOfWeek(now);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    return { start, end, periodKey: dayKey(start) };
  }
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end, periodKey: dayKey(start) };
}

// Đếm tiến độ trong kỳ theo loại mục tiêu.
async function computeMissionProgress(studentId, mission, now = new Date()) {
  const { start, end } = getPeriodRange(mission.type, now);
  const query = { student: studentId, createdAt: { $gte: start, $lt: end } };
  switch (mission.goalType) {
    case "perfect_score": // số lần đạt tuyệt đối
      return Attempt.countDocuments({ ...query, $expr: { $eq: ["$score", "$totalQuestions"] } });
    case "checkin_days": // điểm danh lưu theo ngày giờ VN ("YYYY-MM-DD") nên so theo dayKey
      return CheckIn.countDocuments({ student: studentId, dayKey: { $gte: vnDayKey(start), $lt: vnDayKey(end) } });
    case "tests_completed": // số bài kiểm tra khác nhau (làm lại cùng một đề chỉ tính một lần)
      return (await TestAttempt.distinct("test", query)).length;
    case "correct_answers": { // tổng câu đúng
      const [row] = await Attempt.aggregate([{ $match: query }, { $group: { _id: null, total: { $sum: "$score" } } }]);
      return row?.total || 0;
    }
    case "lessons_completed": // số bài khác nhau đã luyện tập
      return (await Attempt.distinct("lesson", query)).length;
    default: // số lượt luyện tập
      return Attempt.countDocuments(query);
  }
}

// Đọc tiến độ + đã nhận thưởng chưa của MỌI nhiệm vụ cùng lúc (song song), thay vì hỏi từng nhiệm vụ một.
// Trước đây mỗi nhiệm vụ đợi xong mới tới nhiệm vụ sau, nên trang chậm khi cơ sở dữ liệu ở xa.
function loadStates(studentId, missions, now) {
  return Promise.all(
    missions.map(async (mission) => {
      const { periodKey } = getPeriodRange(mission.type, now);
      const [claim, progress] = await Promise.all([
        MissionClaim.exists({ student: studentId, mission: mission._id, periodKey }),
        computeMissionProgress(studentId, mission, now),
      ]);
      return { mission, periodKey, claimed: !!claim, progress };
    }),
  );
}

// Nhiệm vụ đã đủ tiến độ mà chưa nhận thưởng: học sinh được báo và tự bấm "Nhận thưởng" (claimMission).
const readyFromStates = (states) =>
  states
    .filter((st) => !st.claimed && st.progress >= st.mission.goalValue)
    .map(({ mission }) => ({ _id: mission._id, title: mission.title, type: mission.type, rewardPoints: mission.rewardPoints }));

async function readyMissions(studentId, now = new Date()) {
  const missions = await Mission.find({ isActive: true }).sort({ type: 1, createdAt: 1 });
  return readyFromStates(await loadStates(studentId, missions, now));
}

// Dùng sau khi nộp bài / điểm danh để báo "có nhiệm vụ chờ nhận thưởng"; lỗi ở đây không được làm hỏng việc vừa làm.
const readyMissionsSafely = (studentId) =>
  readyMissions(studentId).catch((err) => {
    console.error("[mission] không đọc được nhiệm vụ chờ nhận:", err.message);
    return [];
  });

// Danh sách nhiệm vụ; học sinh thì kèm tiến độ, đã nhận thưởng kỳ này chưa và đã đủ điều kiện nhận chưa (ready).
async function listMissions(user) {
  const missions = await Mission.find(isStaff(user) ? {} : { isActive: true }).sort({ type: 1, createdAt: 1 });
  if (!user || user.role !== "Student") return missions.map((m) => ({ ...m.toObject(), progress: 0, claimed: false, ready: false }));
  const states = await loadStates(user._id, missions, new Date());
  return states.map((st) => ({
    ...st.mission.toObject(),
    progress: st.progress,
    claimed: st.claimed,
    ready: !st.claimed && st.progress >= st.mission.goalValue,
    periodKey: st.periodKey,
  }));
}

async function claimMission(studentId, missionId) {
  const mission = await Mission.findById(missionId);
  if (!mission || !mission.isActive) throw notFound("Không tìm thấy nhiệm vụ");
  const now = new Date();
  const { periodKey } = getPeriodRange(mission.type, now);
  if (await MissionClaim.exists({ student: studentId, mission: mission._id, periodKey })) throw conflict("Nhiệm vụ này đã được nhận thưởng rồi");
  const progress = await computeMissionProgress(studentId, mission, now); // không tin số ở giao diện
  if (progress < mission.goalValue) throw badRequest("Chưa hoàn thành nhiệm vụ này");

  try {
    await MissionClaim.create({ student: studentId, mission: mission._id, periodKey, rewardPoints: mission.rewardPoints });
  } catch (err) {
    // index unique (học sinh, nhiệm vụ, kỳ) → nhận lần 2 bị lỗi trùng khoá
    if (err.code === 11000) throw conflict("Nhiệm vụ này đã được nhận thưởng rồi");
    throw err;
  }
  const user = await User.findByIdAndUpdate(studentId, { $inc: { points: mission.rewardPoints } }, { returnDocument: "after" });
  await Notification.create({
    user: studentId,
    type: "mission",
    icon: "gift",
    title: `Đã nhận thưởng nhiệm vụ: ${mission.title}`,
    body: `Em được cộng ${mission.rewardPoints} điểm thưởng.`,
    link: "/nhiem-vu",
  }).catch(() => {});
  return { points: user.points, rewardPoints: mission.rewardPoints };
}

// ----- Quản trị -----
const createMission = (body) => Mission.create(body);

async function updateMission(id, body) {
  const mission = await Mission.findByIdAndUpdate(id, body, { returnDocument: "after", runValidators: true });
  if (!mission) throw notFound("Không tìm thấy nhiệm vụ");
  return mission;
}

const removeMission = async (id) => {
  await Mission.findByIdAndDelete(id);
  return null;
};

module.exports = { getPeriodRange, computeMissionProgress, readyMissions, readyMissionsSafely, listMissions, claimMission, createMission, updateMission, removeMission };
