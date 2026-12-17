// ============================================================================
// ĐẤU TRỰC TIẾP: TÌM phòng → GHÉP → hoặc tạo phòng CHỜ 2 phút.
// Ghép được thì đẩy ngay qua WebSocket cho người đang chờ; liveStatus chỉ còn là đường dự phòng.
// ============================================================================
const User = require("../../models/User");
const ArenaRun = require("../../models/ArenaRun");
const ArenaChallenge = require("../../models/ArenaChallenge");
const { badRequest, notFound } = require("../../utils/httpError");
const { pushToUser } = require("./realtimeBus");
const { pickQuestionIds, startPayload } = require("./questionService");
const { gradeOf, createRun } = require("./runService");
const { dropWaitingLive, settleForfeit } = require("./cleanupService");
const { LIVE_WAIT_SECONDS, LIVE_PLAY_MINUTES, LIVE_IDLE_FORFEIT_MS } = require("./constants");

// Tiến độ một lượt: đã trả lời mấy câu, đúng mấy câu, xong chưa.
const progressOf = (run) => ({
  answered: run?.answers?.length || 0,
  score: run?.answers?.filter((a) => a.correct).length || 0,
  done: run?.status === "done",
});

// Nút "Tìm đối thủ".
async function joinLive(user, subject) {
  const grade = gradeOf(user);
  const me = user._id;
  if (!subject) throw badRequest("Chọn môn để thi đấu");
  await dropWaitingLive(me); // xoá phòng chờ cũ của chính mình

  // 1) TÌM + GHÉP trong một lệnh nguyên tử → hai bạn bấm cùng lúc không bị ghép trùng một phòng
  const matched = await ArenaChallenge.findOneAndUpdate(
    {
      live: true,
      status: "waiting",
      grade,
      subject,
      creator: { $ne: me },
      expiresAt: { $gt: new Date() },
    }, //tìm phòng đang chờ có cùng lớp, cùng môn, không phải do mình tạo ra và chưa hết hạn
    { $set: { status: "accepted", opponent: me, expiresAt: new Date(Date.now() + LIVE_PLAY_MINUTES * 60 * 1000) } },
    { sort: { createdAt: 1 }, returnDocument: "after" }, // ưu tiên phòng chờ lâu nhất
  );
  if (matched) {
    const run = await createRun({ student: me, grade, subject, mode: "duel", challenge: matched._id, questionIds: matched.questions });
    matched.opponentRun = run._id;
    await matched.save();
    pushToUser(matched.creator, "arena:matched", { challengeId: String(matched._id), opponentName: user.fullName });
    const creator = await User.findById(matched.creator).select("fullName").lean();
    return { ...(await startPayload(run)), live: true, matched: true, challengeId: matched._id, opponentName: creator?.fullName || "Bạn" };
  }

  // 2) Chưa có ai → bốc câu, tạo phòng CHỜ, hết hạn sau 2 phút
  const questionIds = await pickQuestionIds(grade, subject);
  const challenge = await ArenaChallenge.create({
    creator: me,
    grade,
    subject,
    live: true,
    realtime: true,
    status: "waiting",
    questions: questionIds,
    expiresAt: new Date(Date.now() + LIVE_WAIT_SECONDS * 1000), // [ĐT] phòng chờ 2 phút
  });
  const run = await createRun({ student: me, grade, subject, mode: "duel", challenge: challenge._id, questionIds });
  challenge.creatorRun = run._id;
  await challenge.save();
  return { ...(await startPayload(run)), live: true, matched: false, challengeId: challenge._id };
}

// Giao diện hỏi định kỳ: phòng đang chờ / đang đấu / đã xong + tiến độ đối thủ.
async function liveStatus(user, challengeId) {
  const me = user._id;
  const ch = await ArenaChallenge.findOne({ _id: challengeId, live: true, $or: [{ creator: me }, { opponent: me }] }).lean();
  if (!ch) throw notFound("Trận đấu này không còn nữa");
  if (ch.status === "waiting" && ch.expiresAt < new Date()) return { state: "expired" }; // hết 2 phút không ai vào

  const iAmCreator = String(ch.creator) === String(me);
  const waiting = ch.status === "waiting";
  const runFields = "answers status score durationSeconds updatedAt";
  const [myRun, oppRun, opp] = await Promise.all([
    ArenaRun.findById(iAmCreator ? ch.creatorRun : ch.opponentRun).select(runFields).lean(),
    waiting ? null : ArenaRun.findById(iAmCreator ? ch.opponentRun : ch.creatorRun).select(runFields).lean(),
    waiting ? null : User.findById(iAmCreator ? ch.opponent : ch.creator).select("fullName").lean(),
  ]);

  // Bạn kia bỏ dở quá 2 phút (đóng trang/mất mạng) mà em đã xong → em thắng cuộc.
  const oppIdle = oppRun && oppRun.status !== "done" && Date.now() - new Date(oppRun.updatedAt).getTime() > LIVE_IDLE_FORFEIT_MS;
  if (ch.status === "accepted" && myRun?.status === "done" && oppIdle) {
    await settleForfeit(ch, me, { reason: "idle" });
    Object.assign(ch, { status: "done", draw: false, winner: me, forfeit: true });
  }

  const oppProgress = oppRun ? progressOf(oppRun) : null;
  const data = {
    state: ch.status === "waiting" ? "waiting" : ch.status === "done" ? "done" : "playing",
    opponentName: opp?.fullName || null,
    me: progressOf(myRun),
    // điểm của đối thủ chỉ lộ ra khi trận đã xong
    opp: oppProgress ? { answered: oppProgress.answered, done: oppProgress.done, ...(ch.status === "done" ? { score: oppProgress.score } : {}) } : null,
    total: ch.questions.length,
  };
  if (ch.status === "done") {
    data.result = {
      result: ch.draw ? "draw" : String(ch.winner) === String(me) ? "win" : "lose",
      myScore: myRun?.score ?? data.me.score,
      theirScore: oppRun?.score ?? data.opp?.score ?? 0,
      forfeit: !!ch.forfeit,
    };
  }
  return data;
}

// Nút "Huỷ" khi đang chờ: xoá phòng và lượt chưa chơi.
async function cancelLive(user, challengeId) {
  const ch = await ArenaChallenge.findOne({ _id: challengeId, live: true, creator: user._id, status: "waiting" });
  if (ch) {
    await ArenaRun.deleteMany({ challenge: ch._id, status: "playing" });
    await ArenaChallenge.deleteOne({ _id: ch._id });
  }
  return null;
}

module.exports = { progressOf, joinLive, liveStatus, cancelLive };
