const Question = require("../../models/Question");
const User = require("../../models/User");
const ArenaRun = require("../../models/ArenaRun");
const ArenaChallenge = require("../../models/ArenaChallenge");
const { notify } = require("../../utils/notify");
const { challengeClosed } = require("../../services/arena/arenaNotices");
const { getArenaConfig } = require("../../services/arena/arenaConfig");
const { CREATOR_PLAY_MINUTES, closeInvites, pickQuestions, startPayload, sweepChallenges } = require("../../services/arena/arenaService");

async function createChallenge(req, res, next) {
  try {
    if (!req.user.grade)
      return res
        .status(400)
        .json({ success: false, message: "Em cần chọn lớp trước" });
    const grade = req.user.grade._id || req.user.grade;
    const me = req.user._id;
    const { subject, opponent } = req.body;
    if (!subject)
      return res
        .status(400)
        .json({ success: false, message: "Chọn môn để thách đấu" });
    const cfg = await getArenaConfig();
    await sweepChallenges();
    if (opponent) {
      const friend = await User.findOne({
        _id: opponent,
        role: "Student",
        grade,
        isActive: true,
      }).select("_id fullName");
      if (!friend || String(friend._id) === String(me))
        return res
          .status(400)
          .json({
            success: false,
            message: "Không tìm thấy bạn này trong lớp",
          });
      // Mỗi cặp chỉ có một trận đang chờ, theo cả hai chiều.
      const pending = await ArenaChallenge.findOne({
        live: { $ne: true },
        status: { $in: ["waiting", "open", "accepted"] },
        $or: [
          { creator: me, opponent: friend._id },
          { creator: friend._id, opponent: me },
        ],
      }).select("creator status");
      if (pending) {
        const theyAsked =
          String(pending.creator) === String(friend._id) &&
          pending.status === "open";
        return res.status(400).json({
          success: false,
          message: theyAsked
            ? `${friend.fullName} đang thách đấu em đấy, em hãy nhận lời ở mục "Thách đấu đang chờ em"`
            : `Em và ${friend.fullName} đang có một trận thách đấu chưa xong`,
        });
      }
      // Bạn vừa từ chối → chờ một thời gian rồi mới mời lại (tránh mời liên tục).
      if (cfg.declineCooldownHours > 0) {
        const since = new Date(Date.now() - cfg.declineCooldownHours * 3600000);
        const declined = await ArenaChallenge.findOne({
          creator: me,
          opponent: friend._id,
          status: "declined",
          respondedAt: { $gte: since },
        })
          .select("respondedAt")
          .lean();
        if (declined) {
          const h = Math.max(
            1,
            Math.ceil(
              (new Date(declined.respondedAt).getTime() +
                cfg.declineCooldownHours * 3600000 -
                Date.now()) /
                3600000,
            ),
          );
          return res
            .status(400)
            .json({
              success: false,
              message: `${friend.fullName} vừa từ chối lời mời. Khoảng ${h} giờ nữa em mới mời lại bạn ấy được`,
            });
        }
      }
    }
    const active = await ArenaChallenge.countDocuments({
      creator: me,
      live: { $ne: true },
      status: { $in: ["waiting", "open", "accepted"] },
    });
    if (active >= cfg.maxPending)
      return res
        .status(400)
        .json({
          success: false,
          message: `Em đang có ${active} lời thách đấu chưa xong. Đợi các bạn trả lời hoặc huỷ bớt rồi thách tiếp nhé`,
        });
    const picked = await pickQuestions(grade, subject);
    if (!picked)
      return res
        .status(400)
        .json({
          success: false,
          message: "Môn này chưa đủ câu hỏi để thi đấu",
        });
    const questionIds = picked.map((q) => q._id);
    const challenge = await ArenaChallenge.create({
      creator: me,
      opponent: opponent || undefined,
      grade,
      subject,
      questions: questionIds,
      expiresAt: new Date(Date.now() + CREATOR_PLAY_MINUTES * 60000),
    });
    const run = await ArenaRun.create({
      student: me,
      grade,
      subject,
      mode: "duel",
      status: "playing",
      challenge: challenge._id,
      questions: questionIds,
      totalQuestions: questionIds.length,
    });
    const qs = await Question.find({ _id: { $in: questionIds } }).lean();
    res
      .status(201)
      .json({
        success: true,
        data: { ...startPayload(run, qs), challengeId: challenge._id },
      });
  } catch (err) {
    next(err);
  }
}

async function declineChallenge(req, res, next) {
  try {
    const me = req.user._id;
    const ch = await ArenaChallenge.findOne({
      _id: req.params.id,
      status: "open",
      creator: { $ne: me },
    }).populate("subject", "name");
    if (!ch)
      return res
        .status(404)
        .json({ success: false, message: "Lời thách đấu này không còn nữa" });
    if (!ch.opponent) {
      await ArenaChallenge.updateOne(
        { _id: ch._id },
        { $addToSet: { skippedBy: me } },
      );
      return res.json({ success: true, data: { skipped: true } });
    }
    if (String(ch.opponent) !== String(me))
      return res
        .status(403)
        .json({
          success: false,
          message: "Lời thách đấu này không dành cho em",
        });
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
          opponentName: req.user.fullName,
          subject: ch.subject?.name,
        }),
      );
    }
    res.json({ success: true, data: { declined: true } });
  } catch (err) {
    next(err);
  }
}

async function cancelChallenge(req, res, next) {
  try {
    const r = await ArenaChallenge.updateOne(
      { _id: req.params.id, creator: req.user._id, status: "open" },
      { $set: { status: "cancelled", respondedAt: new Date() } },
    );
    if (!r.modifiedCount)
      return res
        .status(400)
        .json({
          success: false,
          message: "Không huỷ được: bạn ấy đã nhận lời hoặc lời mời đã đóng",
        });
    await closeInvites(req.params.id);
    res.json({ success: true, data: null });
  } catch (err) {
    next(err);
  }
}

module.exports = { createChallenge, declineChallenge, cancelChallenge };
