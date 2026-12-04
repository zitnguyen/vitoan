// ============================================================================
// BẢNG XẾP HẠNG & GIẢI TUẦN
// ============================================================================
const mongoose = require("mongoose");
const User = require("../../models/User");
const Grade = require("../../models/Grade");
const Subject = require("../../models/Subject");
const ArenaRun = require("../../models/ArenaRun");
const ArenaSettlement = require("../../models/ArenaSettlement");
const { notify } = require("../../utils/notify");
const { weeklyPrize } = require("./arenaNotices");
const { getArenaConfig } = require("./arenaConfig");
const { weekRange, weekStartKey, prevWeekKey, weekLabel } = require("./arenaTime");

// Bảng xếp hạng một lớp + môn: mỗi học sinh lấy lượt TỐT NHẤT (trong khoảng from–to nếu có).
async function boardFor({ grade, subject, from, to, meId, limit = 10 }) {
  const match = {
    grade: new mongoose.Types.ObjectId(String(grade)),
    subject: new mongoose.Types.ObjectId(String(subject)),
    status: { $ne: "playing" }, // [ĐT] bỏ qua lượt bỏ dở (playing)
  };
  if (from) match.createdAt = { $gte: from, $lt: to };
  const rows = await ArenaRun.aggregate([
    { $match: match },
    { $sort: { score: -1, durationSeconds: 1 } }, // [ĐT] nhiều câu đúng trước, bằng thì nhanh hơn
    {
      $group: {
        _id: "$student",
        score: { $first: "$score" }, // lượt đầu tiên sau khi sắp = lượt tốt nhất
        totalQuestions: { $first: "$totalQuestions" },
        durationSeconds: { $first: "$durationSeconds" },
        runs: { $sum: 1 },
      },
    },
    { $sort: { score: -1, durationSeconds: 1 } },
    { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "u" } },
    { $unwind: "$u" },
    { $match: { "u.isTest": { $ne: true } } }, // bỏ tài khoản test
  ]);
  const ranked = rows.map((r, i) => ({
    rank: i + 1,
    student: String(r._id),
    name: r.u.fullName,
    equippedFrame: r.u.equippedFrame || "",
    nameColor: r.u.nameColor || "",
    score: r.score,
    totalQuestions: r.totalQuestions,
    durationSeconds: r.durationSeconds,
    runs: r.runs,
    isMe: String(r._id) === String(meId),
  }));
  return { top: ranked.slice(0, limit), me: ranked.find((r) => r.isMe) || null };
}

// Chốt giải một tuần cho một lớp: top 3 mỗi môn nhận thưởng. Mỗi tuần/lớp chỉ chốt một lần.
async function settleWeek(grade, weekKey) {
  const existing = await ArenaSettlement.findOne({ weekKey, grade }).lean();
  if (existing) return existing; // đã chốt rồi
  const { start, end } = weekRange(weekKey);
  if (end > new Date()) return null; // tuần chưa kết thúc

  const cfg = await getArenaConfig();
  const winners = [];
  let subjects = [];
  if (cfg.weeklyEnabled) {
    subjects = await ArenaRun.distinct("subject", { grade, createdAt: { $gte: start, $lt: end }, status: { $ne: "playing" } });
    for (const subject of subjects) {
      const { top } = await boardFor({ grade, subject, from: start, to: end, limit: 1000 });
      top
        .filter((r) => r.runs >= cfg.weeklyMinRuns) // đủ số lượt tối thiểu mới được xét
        .slice(0, 3) // top 3
        .forEach((r, i) =>
          winners.push({
            student: r.student,
            subject,
            rank: i + 1,
            reward: cfg.weeklyRewards[i] || 0,
            score: r.score,
            totalQuestions: r.totalQuestions,
            durationSeconds: r.durationSeconds,
          }),
        );
    }
  }

  let doc;
  try {
    doc = await ArenaSettlement.create({ weekKey, grade, skipped: !cfg.weeklyEnabled, winners });
  } catch (err) {
    // index unique (tuần, lớp): hai tiến trình chốt cùng lúc thì chỉ một bản được tạo
    if (err.code === 11000) return ArenaSettlement.findOne({ weekKey, grade }).lean();
    throw err;
  }

  const subjectNames = Object.fromEntries(
    (await Subject.find({ _id: { $in: subjects } }).select("name").lean()).map((x) => [String(x._id), x.name]),
  );
  for (const w of winners) {
    if (w.reward > 0) await User.updateOne({ _id: w.student }, { $inc: { points: w.reward } });
    await notify(
      w.student,
      weeklyPrize({ rank: w.rank, reward: w.reward, subject: subjectNames[String(w.subject)], weekLabel: weekLabel(weekKey) }),
    );
  }
  return doc.toObject();
}

const settleLastWeek = (grade) => settleWeek(grade, prevWeekKey(weekStartKey()));

async function settleAllGrades() {
  const grades = await Grade.find().select("_id").lean();
  for (const g of grades) await settleLastWeek(g._id);
}

module.exports = { boardFor, settleWeek, settleLastWeek, settleAllGrades };
