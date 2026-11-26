const Question = require("../../models/Question");
const User = require("../../models/User");
const ArenaRun = require("../../models/ArenaRun");
const ArenaChallenge = require("../../models/ArenaChallenge");
const { LIVE_WAIT_SECONDS, dropWaitingLive, pickQuestions, progressOf, settleForfeit, startPayload } = require("../../services/arena/arenaService");

async function liveQueue(req, res, next) {
  try {
    if (!req.user.grade)
      return res
        .status(400)
        .json({ success: false, message: "Em cần chọn lớp trước" });
    const grade = req.user.grade._id || req.user.grade;
    const me = req.user._id;
    const { subject } = req.body;
    if (!subject)
      return res
        .status(400)
        .json({ success: false, message: "Chọn môn để thi đấu" });
    await dropWaitingLive(me);

    const matched = await ArenaChallenge.findOneAndUpdate(
      {
        live: true,
        status: "waiting",
        grade,
        subject,
        creator: { $ne: me },
        expiresAt: { $gt: new Date() },
      },
      {
        $set: {
          status: "accepted",
          opponent: me,
          expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        },
      },
      { sort: { createdAt: 1 }, returnDocument: "after" },
    );
    if (matched) {
      const run = await ArenaRun.create({
        student: me,
        grade,
        subject,
        mode: "duel",
        status: "playing",
        challenge: matched._id,
        questions: matched.questions,
        totalQuestions: matched.questions.length,
      });
      matched.opponentRun = run._id;
      await matched.save();
      const qs = await Question.find({
        _id: { $in: matched.questions },
      }).lean();
      const creator = await User.findById(matched.creator)
        .select("fullName")
        .lean();
      return res
        .status(201)
        .json({
          success: true,
          data: {
            ...startPayload(run, qs),
            live: true,
            matched: true,
            challengeId: matched._id,
            opponentName: creator?.fullName || "Bạn",
          },
        });
    }

    // 2) chưa có ai → tạo phòng chờ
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
      grade,
      subject,
      live: true,
      status: "waiting",
      questions: questionIds,
      expiresAt: new Date(Date.now() + LIVE_WAIT_SECONDS * 1000),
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
    challenge.creatorRun = run._id;
    await challenge.save();
    const qs = await Question.find({ _id: { $in: questionIds } }).lean();
    res
      .status(201)
      .json({
        success: true,
        data: {
          ...startPayload(run, qs),
          live: true,
          matched: false,
          challengeId: challenge._id,
        },
      });
  } catch (err) {
    next(err);
  }
}

async function liveStatus(req, res, next) {
  try {
    const ch = await ArenaChallenge.findOne({
      _id: req.params.id,
      live: true,
      $or: [{ creator: req.user._id }, { opponent: req.user._id }],
    }).lean();
    if (!ch)
      return res
        .status(404)
        .json({ success: false, message: "Trận đấu này không còn nữa" });
    const iAmCreator = String(ch.creator) === String(req.user._id);
    if (ch.status === "waiting" && ch.expiresAt < new Date()) {
      return res.json({ success: true, data: { state: "expired" } });
    }
    const [myRun, oppRun, opp] = await Promise.all([
      ArenaRun.findById(iAmCreator ? ch.creatorRun : ch.opponentRun)
        .select("answers status score durationSeconds updatedAt")
        .lean(),
      ch.status === "waiting"
        ? null
        : ArenaRun.findById(iAmCreator ? ch.opponentRun : ch.creatorRun)
            .select("answers status score durationSeconds updatedAt")
            .lean(),
      ch.status === "waiting"
        ? null
        : User.findById(iAmCreator ? ch.opponent : ch.creator)
            .select("fullName")
            .lean(),
    ]);
    // Bạn kia bỏ dở quá 2 phút (đóng trang/mất mạng) mà em đã xong → em thắng cuộc.
    if (
      ch.status === "accepted" &&
      myRun?.status === "done" &&
      oppRun &&
      oppRun.status !== "done" &&
      Date.now() - new Date(oppRun.updatedAt).getTime() > 120000
    ) {
      await settleForfeit(ch, req.user._id);
      ch.status = "done";
      ch.draw = false;
      ch.winner = req.user._id;
      ch.forfeit = true;
    }
    const data = {
      state:
        ch.status === "waiting"
          ? "waiting"
          : ch.status === "done"
            ? "done"
            : "playing",
      opponentName: opp?.fullName || null,
      me: progressOf(myRun),
      opp: oppRun
        ? (({ answered, done, score }) => ({
            answered,
            done,
            ...(ch.status === "done" ? { score } : {}),
          }))(progressOf(oppRun))
        : null,
      total: ch.questions.length,
    };
    if (ch.status === "done") {
      const myScore = myRun?.score ?? data.me.score;
      data.result = {
        result: ch.draw
          ? "draw"
          : String(ch.winner) === String(req.user._id)
            ? "win"
            : "lose",
        myScore,
        theirScore: oppRun?.score ?? data.opp?.score ?? 0,
        forfeit: !!ch.forfeit,
      };
    }
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function liveCancel(req, res, next) {
  try {
    const ch = await ArenaChallenge.findOne({
      _id: req.params.id,
      live: true,
      creator: req.user._id,
      status: "waiting",
    });
    if (ch) {
      await ArenaRun.deleteMany({ challenge: ch._id, status: "playing" });
      await ArenaChallenge.deleteOne({ _id: ch._id });
    }
    res.json({ success: true, data: null });
  } catch (err) {
    next(err);
  }
}

module.exports = { liveQueue, liveStatus, liveCancel };
