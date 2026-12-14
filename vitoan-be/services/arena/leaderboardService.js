// ============================================================================
// BẢNG XẾP HẠNG
// ============================================================================
const mongoose = require("mongoose");
const User = require("../../models/User");
const ArenaRun = require("../../models/ArenaRun");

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

module.exports = { boardFor };
