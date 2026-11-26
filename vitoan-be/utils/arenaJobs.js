const ArenaSettlement = require("../models/ArenaSettlement");
const ArenaChallenge = require("../models/ArenaChallenge");
const ArenaRun = require("../models/ArenaRun");
const { sweepChallenges, settleAllGrades } = require("../controllers/arenaController");

const EVERY_MS = 5 * 60 * 1000; // 5 phút

// Bản chốt giải cũ (trước khi chốt theo từng lớp) không có trường grade:
// gán lớp theo lượt thi của người đoạt giải; bản không có ai đoạt giải thì xoá để chốt lại đúng cho từng lớp.
async function migrateLegacySettlements() {
  const legacy = await ArenaSettlement.find({ $or: [{ grade: { $exists: false } }, { grade: null }] });
  for (const doc of legacy) {
    const w = doc.winners[0];
    const run = w ? await ArenaRun.findOne({ student: w.student, subject: w.subject }).select("grade").lean() : null;
    if (run?.grade) {
      doc.grade = run.grade;
      await doc.save().catch(() => ArenaSettlement.deleteOne({ _id: doc._id })); // trùng tuần + lớp → bản mới đã có
    } else if (!w) {
      await ArenaSettlement.deleteOne({ _id: doc._id });
    }
  }
}

async function tick() {
  try {
    await sweepChallenges({ force: true });
    await settleAllGrades();
  } catch (err) {
    console.error("[arena] tác vụ định kỳ lỗi:", err.message);
  }
}

async function startArenaJobs() {
  try {
    // Bỏ index cũ (weekKey duy nhất toàn hệ thống) → index mới (weekKey + lớp).
    await ArenaSettlement.syncIndexes();
    await ArenaChallenge.syncIndexes();
    await migrateLegacySettlements();
  } catch (err) {
    console.error("[arena] chuẩn bị dữ liệu lỗi:", err.message);
  }
  await tick();
  setInterval(tick, EVERY_MS).unref();
  console.log("[arena] Đã bật dọn thách đấu quá hạn + tự chốt giải tuần (5 phút/lần)");
}

module.exports = { startArenaJobs };
