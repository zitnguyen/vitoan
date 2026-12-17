// ============================================================================
// DỌN DẸP & XỬ THUA: lời mời quá hạn, trận nhận lời mà không chơi, phòng chờ bỏ dở.
// Được gọi định kỳ (arenaJobs.js) và trước một số thao tác (mở sảnh, tạo thách đấu).
// ============================================================================
const User = require("../../models/User");
const Subject = require("../../models/Subject");
const Notification = require("../../models/Notification");
const ArenaRun = require("../../models/ArenaRun");
const ArenaChallenge = require("../../models/ArenaChallenge");
const { notify } = require("../../utils/notify");
const { challengeClosed, forfeitNotice } = require("./arenaNotices");
const { getArenaConfig } = require("./arenaConfig");
const { fillUnanswered } = require("./scoringService");
const { DUEL_REWARD, POINTS_PER_CORRECT, LIVE_STALE_GRACE_MS, SWEEP_MIN_GAP_MS } = require("./constants");

// Đóng các thông báo mời của một lời thách (để nút "Nhận lời" không bấm được nữa).
const closeInvites = (challengeId) =>
  Notification.updateMany({ "meta.challengeId": String(challengeId) }, { $set: { "meta.closed": true } });

// Chốt một lượt bị bỏ dở: câu chưa làm tính sai, điểm hạng = số câu đúng × 10.
async function finalizeAbandonedRun(runId) {
  const run = runId ? await ArenaRun.findById(runId) : null;
  if (!run || run.status !== "playing") return run;
  fillUnanswered(run);
  run.score = run.answers.filter((a) => a.correct).length;
  run.durationSeconds = Math.round(run.answers.reduce((t, a) => t + a.ms, 0) / 1000);
  run.rating = run.score * POINTS_PER_CORRECT;
  run.status = "done";
  run.finishedAt = new Date();
  await run.save();
  return run;
}

// Xử thua cho người bỏ trận, người còn lại thắng (+30) và cả hai nhận thông báo.
async function settleForfeit(ch, winnerId, { minutes, reason } = {}) {
  const winnerIsCreator = String(winnerId) === String(ch.creator);
  const loserId = winnerIsCreator ? ch.opponent : ch.creator;
  // chỉ xử khi trận còn "accepted" → không xử hai lần
  const r = await ArenaChallenge.updateOne(
    { _id: ch._id, status: "accepted" },
    { $set: { status: "done", winner: winnerId, draw: false, forfeit: true, forfeitReason: reason, respondedAt: new Date() } },
  );
  if (!r.modifiedCount) return false;

  const loserRunId = winnerIsCreator ? ch.opponentRun : ch.creatorRun;
  const winnerRunId = winnerIsCreator ? ch.creatorRun : ch.opponentRun;
  await finalizeAbandonedRun(loserRunId || (await ArenaRun.findOne({ challenge: ch._id, student: loserId }).select("_id").lean())?._id);
  if (winnerRunId) await ArenaRun.updateOne({ _id: winnerRunId }, { $inc: { rating: DUEL_REWARD.win } });

  const [winner, loser, subj] = await Promise.all([
    User.findById(winnerId).select("fullName").lean(),
    loserId ? User.findById(loserId).select("fullName").lean() : null,
    Subject.findById(ch.subject).select("name").lean(),
  ]);
  await notify(
    winnerId,
    forfeitNotice({ result: "win", live: ch.live, opponentId: loserId, opponentName: loser?.fullName, subject: subj?.name, minutes, ratingGain: DUEL_REWARD.win }),
  );
  if (loserId) {
    await notify(
      loserId,
      forfeitNotice({ result: "lose", live: ch.live, opponentId: winnerId, opponentName: winner?.fullName, subject: subj?.name, minutes }),
    );
  }
  return true;
}

let lastSweep = 0;

// Dọn toàn bộ thách đấu quá hạn (3 trường hợp).
async function sweepChallenges({ force = false } = {}) {
  if (!force && Date.now() - lastSweep < SWEEP_MIN_GAP_MS) return; // vừa dọn xong thì thôi
  lastSweep = Date.now();
  const now = new Date();
  const cfg = await getArenaConfig();

  // 1) Phòng/lời thách chưa mở (người thách chưa chơi xong) quá hạn → xoá luôn, kèm lượt dở.
  const stale = await ArenaChallenge.find({
    status: "waiting",
    $or: [
      { live: { $ne: true }, expiresAt: { $lt: now } },
      { live: true, expiresAt: { $lt: new Date(now.getTime() - LIVE_STALE_GRACE_MS) } },
    ],
  })
    .select("_id")
    .lean();
  if (stale.length) {
    const ids = stale.map((c) => c._id);
    await ArenaRun.deleteMany({ challenge: { $in: ids }, status: "playing" });
    await ArenaChallenge.deleteMany({ _id: { $in: ids }, status: "waiting" });
  }

  // 2) Lời mời hết hạn mà chưa ai nhận → "expired", báo cho người thách.
  const expired = await ArenaChallenge.find({ status: "open", expiresAt: { $lt: now } })
    .populate("opponent", "fullName")
    .populate("subject", "name")
    .lean();
  for (const ch of expired) {
    const r = await ArenaChallenge.updateOne({ _id: ch._id, status: "open" }, { $set: { status: "expired", respondedAt: now } });
    if (!r.modifiedCount) continue;
    await closeInvites(ch._id);
    const hours = Math.max(1, Math.round((new Date(ch.expiresAt) - new Date(ch.updatedAt)) / 3600000)) || cfg.challengeHours;
    await notify(
      ch.creator,
      challengeClosed({ reason: "expired", opponentId: ch.opponent?._id, opponentName: ch.opponent?.fullName, subject: ch.subject?.name, hours }),
    );
  }

  // 3) Đã nhận lời nhưng không chơi xong đúng hạn.
  const late = await ArenaChallenge.find({ status: "accepted", expiresAt: { $lt: now } }).lean();
  for (const ch of late) {
    if (!ch.live) {
      await settleForfeit(ch, ch.creator, { minutes: cfg.playMinutes, reason: "timeout" }); // thách đấu thường: người nhận lời bỏ → thua
      continue;
    }
    const [a, b] = await Promise.all([
      ArenaRun.findById(ch.creatorRun).select("status").lean(),
      ArenaRun.findById(ch.opponentRun).select("status").lean(),
    ]);
    const aDone = a?.status === "done";
    const bDone = b?.status === "done";
    if (aDone !== bDone) {
      await settleForfeit(ch, aDone ? ch.creator : ch.opponent, { reason: "timeout" }); // một bên xong, một bên bỏ
    } else if (!aDone && !bDone) {
      // cả hai cùng bỏ → không tính thắng thua
      const r = await ArenaChallenge.updateOne({ _id: ch._id, status: "accepted" }, { $set: { status: "expired", respondedAt: now } });
      if (r.modifiedCount) await Promise.all([finalizeAbandonedRun(ch.creatorRun), finalizeAbandonedRun(ch.opponentRun)]);
    }
  }
}

// Xoá phòng đấu trực tuyến đang chờ của học sinh (khi bấm tìm trận mới hoặc huỷ).
async function dropWaitingLive(studentId) {
  const old = await ArenaChallenge.find({ creator: studentId, live: true, status: "waiting" });
  for (const c of old) {
    await ArenaRun.deleteMany({ challenge: c._id, status: "playing" });
    await ArenaChallenge.deleteOne({ _id: c._id });
  }
}

module.exports = { closeInvites, finalizeAbandonedRun, settleForfeit, sweepChallenges, dropWaitingLive };
