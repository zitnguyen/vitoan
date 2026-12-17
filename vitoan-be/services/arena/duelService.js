// ============================================================================
// PHÂN THẮNG THUA KHI MỘT LƯỢT THÁCH ĐẤU / ĐẤU TRỰC TIẾP KẾT THÚC
// runService.finishRun gọi resolveDuel(); hàm trả về thông tin trận + điểm thưởng thắng/thua.
// ============================================================================
const { pushToGrade } = require("./realtimeBus");
const User = require("../../models/User");
const Subject = require("../../models/Subject");
const ArenaRun = require("../../models/ArenaRun");
const ArenaChallenge = require("../../models/ArenaChallenge");
const { notify } = require("../../utils/notify");
const { challengeReceived, duelResult } = require("./arenaNotices");
const { getArenaConfig } = require("./arenaConfig");
const { compareDuel, duelReward, flipResult } = require("./scoringService");

const nameOf = async (userId) => (await User.findById(userId).select("fullName").lean())?.fullName;
const subjectNameOf = async (subjectId) => (await Subject.findById(subjectId).select("name").lean())?.name;

// Đấu trực tuyến: nếu bạn kia đã xong thì có kết quả; người về SAU chốt trận (xem settleLiveDuel).
async function resolveLive(ch, run, mine) {
  const isCreator = String(ch.creator) === String(run.student);
  const role = isCreator ? "creator" : "opponent";
  const otherRunId = isCreator ? ch.opponentRun : ch.creatorRun;
  const other = otherRunId ? await ArenaRun.findById(otherRunId).lean() : null;
  if (!other || other.status !== "done") {
    return { bonus: 0, duel: { role, live: true, challengeId: ch._id, status: "waiting-for-opponent" } };
  }
  // Trận realtime: bằng điểm là hoà (không xét tổng thời gian vì hai bên cùng chơi một câu một lúc).
  const theirSeconds = ch.realtime ? mine.seconds : other.durationSeconds;
  const outcome = compareDuel(mine, { score: other.score, seconds: theirSeconds });
  return {
    bonus: duelReward(outcome.result),
    duel: { role, live: true, challengeId: ch._id, result: outcome.result, theirScore: other.score, theirSeconds: other.durationSeconds },
    liveSettle: { ch, other, outcome }, // chốt sau khi đã lưu lượt của mình
  };
}

// Thách đấu thường – người thách vừa chơi xong: mở lời mời, hẹn giờ, báo cho bạn được thách.
async function openChallenge(ch, run, mine) {
  const cfg = await getArenaConfig();
  ch.creatorRun = run._id;
  ch.status = "open";
  ch.expiresAt = new Date(Date.now() + cfg.challengeHours * 3600000);
  await ch.save();
  if (!ch.opponent) pushToGrade(ch.grade, "arena:changed"); // lời thách cả lớp
  if (ch.opponent) {
    const [fromName, subject] = await Promise.all([nameOf(run.student), subjectNameOf(ch.subject)]);
    await notify(
      ch.opponent,
      challengeReceived({
        challengeId: ch._id,
        fromId: run.student,
        fromName,
        subject,
        score: mine.score,
        total: run.totalQuestions,
        seconds: mine.seconds,
        hours: cfg.challengeHours,
        expiresAt: ch.expiresAt,
      }),
    );
  }
  return {
    bonus: 0,
    duel: { role: "creator", status: "waiting-for-friend", direct: !!ch.opponent, expiresAt: ch.expiresAt, hours: cfg.challengeHours },
  };
}

// Thách đấu thường – bạn nhận lời vừa chơi xong: so với người thách, chốt trận, thưởng cả hai.
async function finishChallenge(ch, run, mine) {
  const first = await ArenaRun.findById(ch.creatorRun).lean();
  const theirs = { score: first?.score ?? 0, seconds: first?.durationSeconds ?? 0 };
  const outcome = compareDuel(mine, theirs);
  ch.opponentRun = run._id;
  ch.status = "done";
  ch.draw = outcome.draw;
  ch.winner = outcome.draw ? undefined : outcome.iWin ? run.student : ch.creator;
  ch.respondedAt = new Date();
  await ch.save();

  // người thách cũng nhận thưởng theo kết quả nhìn từ phía họ
  const creatorResult = flipResult(outcome.result);
  const creatorGain = duelReward(creatorResult);
  await ArenaRun.updateOne({ _id: ch.creatorRun }, { $inc: { rating: creatorGain } });
  const [oppName, subject] = await Promise.all([nameOf(run.student), subjectNameOf(ch.subject)]);
  await notify(
    ch.creator,
    duelResult({
      live: false,
      result: creatorResult,
      opponentId: run.student,
      opponentName: oppName,
      subject,
      myScore: theirs.score,
      theirScore: mine.score,
      total: run.totalQuestions,
      mySeconds: theirs.seconds,
      theirSeconds: mine.seconds,
      ratingGain: creatorGain,
    }),
  );
  return {
    bonus: duelReward(outcome.result),
    duel: { role: "opponent", result: outcome.result, theirScore: theirs.score, theirSeconds: theirs.seconds },
  };
}

// Gọi khi một lượt "duel" kết thúc. mine = { score, seconds } của lượt vừa xong.
async function resolveDuel(run, mine) {
  if (run.mode !== "duel" || !run.challenge) return { bonus: 0, duel: null };
  const ch = await ArenaChallenge.findById(run.challenge);
  if (!ch) return { bonus: 0, duel: null };
  if (ch.live && ch.status === "accepted") return resolveLive(ch, run, mine);
  if (ch.live) return { bonus: 0, duel: null };
  const isCreator = String(ch.creator) === String(run.student);
  if (isCreator && ch.status === "waiting") return openChallenge(ch, run, mine);
  if (!isCreator && ch.status === "accepted" && String(ch.opponent) === String(run.student)) return finishChallenge(ch, run, mine);
  return { bonus: 0, duel: null };
}

// Đấu trực tuyến: người về đích SAU chốt kết quả, thưởng và báo cho người về trước.
async function settleLiveDuel(liveSettle, run, mine) {
  const { ch, other, outcome } = liveSettle;
  ch.status = "done";
  ch.respondedAt = new Date();
  ch.draw = outcome.draw;
  ch.winner = outcome.draw ? undefined : outcome.iWin ? run.student : other.student;
  await ch.save();
  const otherResult = flipResult(outcome.result);
  const otherGain = duelReward(otherResult);
  await ArenaRun.updateOne({ _id: other._id }, { $inc: { rating: otherGain } });
  const [myName, subject] = await Promise.all([nameOf(run.student), subjectNameOf(ch.subject)]);
  await notify(
    other.student,
    duelResult({
      live: true,
      result: otherResult,
      opponentId: run.student,
      opponentName: myName,
      subject,
      myScore: other.score,
      theirScore: mine.score,
      total: run.totalQuestions,
      mySeconds: other.durationSeconds,
      theirSeconds: mine.seconds,
      ratingGain: otherGain,
    }),
  );
}

module.exports = { resolveDuel, settleLiveDuel };
