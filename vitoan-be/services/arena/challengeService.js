// ============================================================================
// THÁCH ĐẤU BẠN (không cần online cùng lúc): gửi, nhận lời, từ chối, huỷ.
// Người thách chơi trước một bộ 10 câu; bạn nhận lời chơi sau ĐÚNG bộ câu đó.
// ============================================================================
const User = require("../../models/User");
const ArenaChallenge = require("../../models/ArenaChallenge");
const { notify } = require("../../utils/notify");
const { pushToUser, pushToGrade } = require("./realtimeBus");
const { badRequest, forbidden, notFound } = require("../../utils/httpError");
const { challengeClosed } = require("./arenaNotices");
const { getArenaConfig } = require("./arenaConfig");
const { pickQuestionIds, startPayload } = require("./questionService");
const { gradeOf, createRun } = require("./runService");
const { closeInvites, sweepChallenges } = require("./cleanupService");
const { CREATOR_PLAY_MINUTES } = require("./constants");

const PENDING_STATUSES = ["waiting", "open", "accepted"]; // trận chưa xong

// Kiểm tra được phép thách bạn này không (cùng lớp, chưa có trận dở, không vừa bị từ chối).
async function checkOpponent(me, grade, opponent, cfg) {
  const friend = await User.findOne({
    _id: opponent,
    role: "Student",
    grade,
    isActive: true,
  }).select("_id fullName");
  if (!friend || String(friend._id) === String(me))
    throw badRequest("Không tìm thấy bạn này trong lớp");

  // Mỗi cặp chỉ có một trận đang chờ, theo cả hai chiều.
  const pending = await ArenaChallenge.findOne({
    live: { $ne: true },
    status: { $in: PENDING_STATUSES },
    $or: [
      { creator: me, opponent: friend._id },
      { creator: friend._id, opponent: me },
    ],
  }).select("creator status");
  if (pending) {
    const theyAsked =
      String(pending.creator) === String(friend._id) &&
      pending.status === "open";
    throw badRequest(
      theyAsked
        ? `${friend.fullName} đang thách đấu em đấy, em hãy nhận lời ở mục "Thách đấu đang chờ em"`
        : `Em và ${friend.fullName} đang có một trận thách đấu chưa xong`,
    );
  }

  // Bạn vừa từ chối → chờ một thời gian rồi mới mời lại (tránh mời liên tục).
  if (cfg.declineCooldownHours > 0) {
    const cooldownMs = cfg.declineCooldownHours * 3600000;
    const declined = await ArenaChallenge.findOne({
      creator: me,
      opponent: friend._id,
      status: "declined",
      respondedAt: { $gte: new Date(Date.now() - cooldownMs) },
    })
      .select("respondedAt")
      .lean();
    if (declined) {
      const h = Math.max(
        1,
        Math.ceil(
          (new Date(declined.respondedAt).getTime() + cooldownMs - Date.now()) /
            3600000,
        ),
      );
      throw badRequest(
        `${friend.fullName} vừa từ chối lời mời. Khoảng ${h} giờ nữa em mới mời lại bạn ấy được`,
      );
    }
  }
}

// Gửi lời thách: bốc 10 câu, lưu vào lời thách, người thách vào chơi ngay.
async function createChallenge(user, { subject, opponent }) {
  const grade = gradeOf(user);
  const me = user._id;
  if (!subject) throw badRequest("Chọn môn để thách đấu");
  const cfg = await getArenaConfig();
  await sweepChallenges();
  if (opponent) await checkOpponent(me, grade, opponent, cfg);

  const active = await ArenaChallenge.countDocuments({
    creator: me,
    live: { $ne: true },
    status: { $in: PENDING_STATUSES },
  });
  if (active >= cfg.maxPending) {
    throw badRequest(
      `Em đang có ${active} lời thách đấu chưa xong. Đợi các bạn trả lời hoặc huỷ bớt rồi thách tiếp nhé`,
    );
  }

  const questionIds = await pickQuestionIds(grade, subject);
  const challenge = await ArenaChallenge.create({
    creator: me,
    opponent: opponent || undefined,
    grade,
    subject,
    questions: questionIds, // [ĐT] bộ 10 câu dùng chung cho cả 2 bạn
    expiresAt: new Date(Date.now() + CREATOR_PLAY_MINUTES * 60000),
  });
  const run = await createRun({
    student: me,
    grade,
    subject,
    mode: "duel",
    challenge: challenge._id,
    questionIds,
  });
  return { ...(await startPayload(run)), challengeId: challenge._id };
}

async function acceptChallenge(user, challengeId) {
  const grade = gradeOf(user);
  const me = user._id;
  const challenge = await ArenaChallenge.findById(challengeId);
  const forMe =
    challenge &&
    challenge.opponent &&
    String(challenge.opponent) === String(me);
  const openToAll = challenge && !challenge.opponent;
  if (
    !challenge ||
    challenge.status !== "open" ||
    challenge.expiresAt < new Date() ||
    String(challenge.creator) === String(me) ||
    !(forMe || openToAll)
  ) {
    throw badRequest("Thách đấu này không còn nhận được nữa");
  }

  // Nhận lời NGUYÊN TỬ: điều kiện status "open" và lệnh đổi nằm trong một thao tác → 2 người bấm cùng lúc chỉ 1 người được.
  const cfg = await getArenaConfig();
  const taken = await ArenaChallenge.findOneAndUpdate(
    { _id: challenge._id, status: "open" }, // [ĐT] nhận lời nguyên tử
    {
      $set: {
        opponent: me,
        status: "accepted",
        acceptedAt: new Date(),
        expiresAt: new Date(Date.now() + cfg.playMinutes * 60000),
      },
    },
    { returnDocument: "after" },
  );
  if (!taken) throw badRequest("Thách đấu này vừa có bạn khác nhận rồi");
  await closeInvites(taken._id);

  const run = await createRun({
    student: me,
    grade,
    subject: taken.subject,
    mode: "duel",
    challenge: taken._id,
    questionIds: taken.questions,
  });
  await ArenaChallenge.updateOne(
    { _id: taken._id },
    { $set: { opponentRun: run._id } },
  );
  return {
    ...(await startPayload(run)),
    challengeId: taken._id,
    finishBy: taken.expiresAt,
  };
}

// Từ chối (lời thách riêng) hoặc bỏ qua (lời thách cả lớp).
async function declineChallenge(user, challengeId) {
  const me = user._id;
  const ch = await ArenaChallenge.findOne({
    _id: challengeId,
    status: "open",
    creator: { $ne: me },
  }).populate("subject", "name");
  if (!ch) throw notFound("Lời thách đấu này không còn nữa");
  if (!ch.opponent) {
    await ArenaChallenge.updateOne(
      { _id: ch._id },
      { $addToSet: { skippedBy: me } },
    );
    return { skipped: true };
  }
  if (String(ch.opponent) !== String(me))
    throw forbidden("Lời thách đấu này không dành cho em");
  const r = await ArenaChallenge.updateOne(
    { _id: ch._id, status: "open" },
    { $set: { status: "declined", respondedAt: new Date() } },
  );
  if (r.modifiedCount) {
    await closeInvites(ch._id);
    await notify(
      ch.creator,
      challengeClosed({
        reason: "declined",
        opponentId: me,
        opponentName: user.fullName,
        subject: ch.subject?.name,
      }),
    );
  }
  return { declined: true };
}

// Người thách huỷ lời mời (chỉ khi bạn chưa nhận lời).
async function cancelChallenge(user, challengeId) {
  const invite = await ArenaChallenge.findById(challengeId).select("opponent grade").lean();
  const r = await ArenaChallenge.updateOne(
    { _id: challengeId, creator: user._id, status: "open" },
    { $set: { status: "cancelled", respondedAt: new Date() } },
  );
  if (!r.modifiedCount)
    throw badRequest("Không huỷ được: bạn ấy đã nhận lời hoặc lời mời đã đóng");
  await closeInvites(challengeId);
  // lời mời biến mất ngay trên máy bạn kia
  if (invite?.opponent) pushToUser(invite.opponent, "arena:changed");
  else if (invite) pushToGrade(invite.grade, "arena:changed");
  return null;
}

module.exports = {
  createChallenge,
  acceptChallenge,
  declineChallenge,
  cancelChallenge,
};
