const ArenaChallenge = require("../../models/ArenaChallenge");
const { sweepChallenges } = require("./cleanupService");
const { JOB_EVERY_MS: EVERY_MS } = require("./constants"); // 5 phút

async function tick() {
  try {
    await sweepChallenges({ force: true });
  } catch (err) {
    console.error("[arena] tác vụ định kỳ lỗi:", err.message);
  }
}

async function startArenaJobs() {
  try {
    await ArenaChallenge.syncIndexes();
  } catch (err) {
    console.error("[arena] chuẩn bị dữ liệu lỗi:", err.message);
  }
  await tick();
  setInterval(tick, EVERY_MS).unref();
  console.log("[arena] Đã bật dọn thách đấu quá hạn (5 phút/lần)");
}

module.exports = { startArenaJobs };
