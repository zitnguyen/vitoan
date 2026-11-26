const Question = require("../../models/Question");
const User = require("../../models/User");
const ArenaRun = require("../../models/ArenaRun");
const ArenaChallenge = require("../../models/ArenaChallenge");
const ArenaSettlement = require("../../models/ArenaSettlement");
const { gradeAnswer } = require("../../utils/grading");
const { vnDayKey } = require("../../utils/checkin");
const { notify } = require("../../utils/notify");
const { challengeReceived, duelResult } = require("../../services/arena/arenaNotices");
const { getArenaConfig } = require("../../services/arena/arenaConfig");
const Subject = require("../../models/Subject");
const Notification = require("../../models/Notification");
const { ARENA_SIZE, DUEL_REWARD, QUESTION_SECONDS, TIERS, boardFor, closeInvites, dayStartMs, loadRun, pickQuestions, prevWeekKey, ratingOf, settleLastWeek, startPayload, sweepChallenges, tierInfo, weekLabel, weekRange, weekStartKey } = require("../../services/arena/arenaService");

async function overview(req, res, next) {
  try {
    if (!req.user.grade)
      return res
        .status(400)
        .json({ success: false, message: "Em cần chọn lớp trước" });
    const grade = req.user.grade._id || req.user.grade;
    const subject = req.query.subject;
    const me = req.user._id;
    const cfg = await getArenaConfig();
    await sweepChallenges();
    await settleLastWeek(grade);

    const rating = await ratingOf(me);
    const now = new Date();
    const wk = weekStartKey();
    const { start, end } = weekRange(wk);
    const todayStart = new Date(dayStartMs(vnDayKey()));

    const [
      weekly,
      allTime,
      myRuns,
      runsToday,
      incoming,
      mine,
      lastSettlement,
      arenaNotes,
      allDuels,
    ] = await Promise.all([
      subject
        ? boardFor({ grade, subject, from: start, to: end, meId: me })
        : { top: [], me: null },
      subject ? boardFor({ grade, subject, meId: me }) : { top: [], me: null },
      ArenaRun.find({ student: me, status: { $ne: "playing" } })
        .select("score totalQuestions mode challenge")
        .lean(),
      ArenaRun.countDocuments({
        student: me,
        status: "done",
        createdAt: { $gte: todayStart },
      }),
      ArenaChallenge.find({
        grade,
        status: "open",
        expiresAt: { $gt: now },
        creator: { $ne: me },
        skippedBy: { $ne: me },
        $or: [
          { opponent: me },
          { opponent: { $exists: false } },
          { opponent: null },
        ],
      })
        .sort({ createdAt: -1 })
        .limit(10)
        .populate("creator", "fullName equippedFrame nameColor")
        .populate("creatorRun", "score durationSeconds")
        .populate("subject", "name")
        .lean(),
      ArenaChallenge.find({
        $or: [{ creator: me }, { opponent: me }],
        status: { $ne: "waiting" },
      })
        .sort({ updatedAt: -1 })
        .limit(8)
        .populate("creator", "fullName")
        .populate("opponent", "fullName")
        .populate("creatorRun", "score durationSeconds")
        .populate("opponentRun", "score durationSeconds")
        .populate("subject", "name")
        .lean(),
      ArenaSettlement.findOne({ weekKey: prevWeekKey(wk), grade }).lean(),
      Notification.find({
        user: me,
        type: {
          $in: [
            "challenge",
            "challenge-result",
            "challenge-closed",
            "weekly-prize",
            "arena-live",
          ],
        },
      })
        .sort({ createdAt: -1 })
        .limit(12)
        .lean(),
      ArenaChallenge.find({
        status: "done",
        $or: [{ creator: me }, { opponent: me }],
      })
        .select("winner draw")
        .lean(),
    ]);

    const duels = allDuels;
    const wins = duels.filter((c) => String(c.winner) === String(me)).length;
    const draws = duels.filter((c) => c.draw).length;
    const best = myRuns.reduce((m, r) => Math.max(m, r.score), 0);

    res.json({
      success: true,
      data: {
        config: {
          questions: ARENA_SIZE,
          secondsPerQuestion: QUESTION_SECONDS,
          dailyPaidRuns: cfg.dailyPaidRuns,
          challengeHours: cfg.challengeHours,
          playMinutes: cfg.playMinutes,
          maxPending: cfg.maxPending,
          weeklyEnabled: cfg.weeklyEnabled,
          weeklyRewards: cfg.weeklyRewards,
          weeklyMinRuns: cfg.weeklyMinRuns,
          duelReward: DUEL_REWARD,
        },
        rating,
        tier: tierInfo(rating),
        tiers: TIERS,
        stats: {
          runs: myRuns.length,
          best,
          wins,
          losses: duels.length - wins - draws,
          draws,
          runsToday,
          paidLeft: Math.max(0, cfg.dailyPaidRuns - runsToday),
        },
        weekly: {
          weekKey: wk,
          startsAt: start,
          endsAt: end,
          label: weekLabel(wk),
          ...weekly,
        },
        allTime,
        notifications: arenaNotes.map((n) => ({
          _id: n._id,
          type: n.type,
          icon: n.icon,
          title: n.title,
          body: n.body,
          link: n.link,
          meta: n.meta,
          createdAt: n.createdAt,
          read: !!n.readAt,
        })),
        incoming: incoming.map((c) => ({
          _id: c._id,
          creator: { id: String(c.creator._id), name: c.creator.fullName },
          direct: !!c.opponent,
          subject: c.subject?.name,
          creatorScore: c.creatorRun?.score ?? null,
          creatorSeconds: c.creatorRun?.durationSeconds ?? null,
          expiresAt: c.expiresAt,
        })),
        challenges: mine.map((c) => {
          const iAmCreator = String(c.creator._id) === String(me);
          const myRun = iAmCreator ? c.creatorRun : c.opponentRun;
          const theirRun = iAmCreator ? c.opponentRun : c.creatorRun;
          return {
            _id: c._id,
            subject: c.subject?.name,
            vs: iAmCreator
              ? c.opponent?.fullName || "Cả lớp"
              : c.creator.fullName,
            iAmCreator,
            direct: !!c.opponent,
            live: !!c.live,
            forfeit: !!c.forfeit,
            expiresAt: c.expiresAt,
            status: c.status,
            result:
              c.status !== "done"
                ? null
                : c.draw
                  ? "draw"
                  : String(c.winner) === String(me)
                    ? "win"
                    : "lose",
            myScore: myRun?.score ?? null,
            theirScore: theirRun?.score ?? null,
          };
        }),
        lastWeek: lastSettlement
          ? {
              weekKey: lastSettlement.weekKey,
              label: weekLabel(lastSettlement.weekKey),
              skipped: !!lastSettlement.skipped,
              mine: lastSettlement.winners.filter(
                (w) => String(w.student) === String(me),
              ),
              total: lastSettlement.winners.length,
            }
          : null,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function classmates(req, res, next) {
  try {
    const grade = req.user.grade?._id || req.user.grade;
    const users = await User.find({
      role: "Student",
      grade,
      isActive: true,
      _id: { $ne: req.user._id },
      isTest: { $ne: true },
    })
      .select("fullName avatarUrl equippedFrame")
      .sort({ fullName: 1 })
      .limit(60)
      .lean();
    res.json({
      success: true,
      data: users.map((u) => ({
        id: String(u._id),
        name: u.fullName,
        avatarUrl: u.avatarUrl || "",
        equippedFrame: u.equippedFrame || "",
      })),
    });
  } catch (err) {
    next(err);
  }
}

async function startRun(req, res, next) {
  try {
    if (!req.user.grade)
      return res
        .status(400)
        .json({ success: false, message: "Em cần chọn lớp trước" });
    const grade = req.user.grade._id || req.user.grade;
    const me = req.user._id;
    let { subject } = req.body;
    const { challengeId } = req.body;
    let questionIds;
    let challenge = null;
    let mode = "solo";

    if (challengeId) {
      challenge = await ArenaChallenge.findById(challengeId);
      const mineOnly =
        challenge &&
        challenge.opponent &&
        String(challenge.opponent) === String(me);
      const openToAll = challenge && !challenge.opponent;
      if (
        !challenge ||
        challenge.status !== "open" ||
        challenge.expiresAt < new Date() ||
        String(challenge.creator) === String(me) ||
        !(mineOnly || openToAll)
      ) {
        return res
          .status(400)
          .json({
            success: false,
            message: "Thách đấu này không còn nhận được nữa",
          });
      }
      subject = challenge.subject;
      questionIds = challenge.questions;
      mode = "duel";
      const cfg = await getArenaConfig();
      const taken = await ArenaChallenge.findOneAndUpdate(
        { _id: challenge._id, status: "open" },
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
      if (!taken)
        return res
          .status(400)
          .json({
            success: false,
            message: "Thách đấu này vừa có bạn khác nhận rồi",
          });
      challenge = taken;
      await closeInvites(challenge._id);
    } else {
      if (!subject)
        return res
          .status(400)
          .json({ success: false, message: "Chọn môn để thi đấu" });
      const picked = await pickQuestions(grade, subject);
      if (!picked)
        return res
          .status(400)
          .json({
            success: false,
            message: "Môn này chưa đủ câu hỏi để thi đấu",
          });
      questionIds = picked.map((q) => q._id);
    }

    const run = await ArenaRun.create({
      student: me,
      grade,
      subject,
      mode,
      status: "playing",
      challenge: challenge?._id,
      questions: questionIds,
      totalQuestions: questionIds.length,
    });
    if (challenge)
      await ArenaChallenge.updateOne(
        { _id: challenge._id },
        { $set: { opponentRun: run._id } },
      );
    const qs = await Question.find({ _id: { $in: questionIds } }).lean();
    res
      .status(201)
      .json({
        success: true,
        data: {
          ...startPayload(run, qs),
          ...(challenge
            ? { challengeId: challenge._id, finishBy: challenge.expiresAt }
            : {}),
        },
      });
  } catch (err) {
    next(err);
  }
}

async function answer(req, res, next) {
  try {
    const run = await loadRun(req, res);
    if (!run) return;
    const { question, selectedIndex } = req.body;
    const ms = Math.max(
      0,
      Math.min(Number(req.body.ms) || 0, (QUESTION_SECONDS + 3) * 1000),
    );
    if (!run.questions.some((id) => String(id) === String(question)))
      return res
        .status(400)
        .json({ success: false, message: "Câu hỏi không thuộc lượt thi này" });
    if (run.answers.some((a) => String(a.question) === String(question)))
      return res
        .status(409)
        .json({ success: false, message: "Câu này đã trả lời rồi" });
    const q = await Question.findById(question).lean();
    const idx = Number.isInteger(selectedIndex) ? selectedIndex : -1;
    const correct = idx >= 0 && gradeAnswer(q, { selectedIndex: idx });
    run.answers.push({ question, selectedIndex: idx, correct, ms });
    await run.save();
    // combo hiện tại = số câu đúng liên tiếp tính đến câu này
    let combo = 0;
    for (const a of run.answers) combo = a.correct ? combo + 1 : 0;
    res.json({
      success: true,
      data: {
        correct,
        correctIndex: q.correctIndex,
        explanation: q.explanation || "",
        combo,
        score: run.answers.filter((a) => a.correct).length,
        answered: run.answers.length,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function fifty(req, res, next) {
  try {
    const run = await loadRun(req, res);
    if (!run) return;
    if (run.lifelineUsed)
      return res
        .status(400)
        .json({
          success: false,
          message: "Em đã dùng quyền trợ giúp 50:50 rồi",
        });
    const { question } = req.body;
    if (
      !run.questions.some((id) => String(id) === String(question)) ||
      run.answers.some((a) => String(a.question) === String(question))
    ) {
      return res
        .status(400)
        .json({ success: false, message: "Không dùng được cho câu này" });
    }
    const q = await Question.findById(question).lean();
    const wrong = q.choices
      .map((_, i) => i)
      .filter((i) => i !== q.correctIndex);
    if (wrong.length < 3)
      return res
        .status(400)
        .json({
          success: false,
          message: "Câu này quá ít đáp án để dùng 50:50",
        });
    const hide = wrong.sort(() => Math.random() - 0.5).slice(0, 2);
    run.lifelineUsed = true;
    await run.save();
    res.json({ success: true, data: { hide } });
  } catch (err) {
    next(err);
  }
}

async function finish(req, res, next) {
  try {
    const run = await loadRun(req, res);
    if (!run) return;
    // câu chưa trả lời tính là sai
    for (const id of run.questions) {
      if (!run.answers.some((a) => String(a.question) === String(id)))
        run.answers.push({
          question: id,
          selectedIndex: -1,
          correct: false,
          ms: QUESTION_SECONDS * 1000,
        });
    }
    const correctAnswers = run.answers.filter((a) => a.correct);
    let combo = 0;
    let maxCombo = 0;
    let comboBonus = 0;
    for (const a of run.answers) {
      combo = a.correct ? combo + 1 : 0;
      maxCombo = Math.max(maxCombo, combo);
      if (a.correct && combo >= 3) comboBonus += 5;
    }
    const score = correctAnswers.length;
    const totalMs = run.answers.reduce((s, a) => s + a.ms, 0);
    const avgCorrectMs = correctAnswers.length
      ? correctAnswers.reduce((s, a) => s + a.ms, 0) / correctAnswers.length
      : Infinity;
    const speedBonus = avgCorrectMs < 8000 ? 10 : 0;
    const perfectBonus = score === run.totalQuestions ? 20 : 0;
    const durationSeconds = Math.round(totalMs / 1000);

    let duel = null;
    let duelBonus = 0;
    let liveSettle = null;
    if (run.mode === "duel" && run.challenge) {
      const ch = await ArenaChallenge.findById(run.challenge);
      if (ch && ch.live && ch.status === "accepted") {
        const isCreator = String(ch.creator) === String(run.student);
        const otherId = isCreator ? ch.opponentRun : ch.creatorRun;
        const other = otherId ? await ArenaRun.findById(otherId).lean() : null;
        duel = {
          role: isCreator ? "creator" : "opponent",
          live: true,
          challengeId: ch._id,
          status: "waiting-for-opponent",
        };
        if (other && other.status === "done") {
          const draw =
            score === other.score && durationSeconds === other.durationSeconds;
          const iWin =
            score > other.score ||
            (score === other.score && durationSeconds < other.durationSeconds);
          duelBonus = draw
            ? DUEL_REWARD.draw
            : iWin
              ? DUEL_REWARD.win
              : DUEL_REWARD.lose;
          duel = {
            role: isCreator ? "creator" : "opponent",
            live: true,
            challengeId: ch._id,
            result: draw ? "draw" : iWin ? "win" : "lose",
            theirScore: other.score,
            theirSeconds: other.durationSeconds,
          };
          liveSettle = { ch, other, draw, iWin };
        }
      } else if (ch && !ch.live) {
        const isCreator = String(ch.creator) === String(run.student);
        if (isCreator && ch.status === "waiting") {
          const cfg = await getArenaConfig();
          ch.creatorRun = run._id;
          ch.status = "open";
          ch.expiresAt = new Date(Date.now() + cfg.challengeHours * 3600000);
          await ch.save();
          duel = {
            role: "creator",
            status: "waiting-for-friend",
            direct: !!ch.opponent,
            expiresAt: ch.expiresAt,
            hours: cfg.challengeHours,
          };
          if (ch.opponent) {
            const [me, subj] = await Promise.all([
              User.findById(run.student).select("fullName").lean(),
              Subject.findById(ch.subject).select("name").lean(),
            ]);
            await notify(
              ch.opponent,
              challengeReceived({
                challengeId: ch._id,
                fromId: run.student,
                fromName: me?.fullName,
                subject: subj?.name,
                score,
                total: run.totalQuestions,
                seconds: durationSeconds,
                hours: cfg.challengeHours,
                expiresAt: ch.expiresAt,
              }),
            );
          }
        } else if (
          !isCreator &&
          ch.status === "accepted" &&
          String(ch.opponent) === String(run.student)
        ) {
          const first = await ArenaRun.findById(ch.creatorRun).lean();
          const b = {
            score: first?.score ?? 0,
            sec: first?.durationSeconds ?? 0,
          };
          const draw = score === b.score && durationSeconds === b.sec;
          const iWin =
            score > b.score || (score === b.score && durationSeconds < b.sec);
          ch.opponentRun = run._id;
          ch.status = "done";
          ch.draw = draw;
          ch.winner = draw ? undefined : iWin ? run.student : ch.creator;
          ch.respondedAt = new Date();
          await ch.save();
          duelBonus = draw
            ? DUEL_REWARD.draw
            : iWin
              ? DUEL_REWARD.win
              : DUEL_REWARD.lose;
          duel = {
            role: "opponent",
            result: draw ? "draw" : iWin ? "win" : "lose",
            theirScore: b.score,
            theirSeconds: b.sec,
          };
          // người thách cũng nhận thưởng thắng/hoà/thua khi trận có kết quả
          const creatorGain = draw
            ? DUEL_REWARD.draw
            : iWin
              ? DUEL_REWARD.lose
              : DUEL_REWARD.win;
          await ArenaRun.updateOne(
            { _id: ch.creatorRun },
            { $inc: { rating: creatorGain } },
          );
          const [opp, subj] = await Promise.all([
            User.findById(run.student).select("fullName").lean(),
            Subject.findById(ch.subject).select("name").lean(),
          ]);
          await notify(
            ch.creator,
            duelResult({
              live: false,
              result: draw ? "draw" : iWin ? "lose" : "win",
              opponentId: run.student,
              opponentName: opp?.fullName,
              subject: subj?.name,
              myScore: b.score,
              theirScore: score,
              total: run.totalQuestions,
              mySeconds: b.sec,
              theirSeconds: durationSeconds,
              ratingGain: creatorGain,
            }),
          );
        }
      }
    }

    const gain =
      score * 10 + comboBonus + speedBonus + perfectBonus + duelBonus;
    const before = await ratingOf(run.student);
    run.status = "done";
    run.score = score;
    run.durationSeconds = durationSeconds;
    run.maxCombo = maxCombo;
    run.rating = gain;
    run.finishedAt = new Date();
    await run.save();
    const after = before + gain;

    // Trận trực tiếp: người về đích SAU chốt kết quả, thưởng + báo cho người về trước.
    if (liveSettle) {
      const { ch, other, draw, iWin } = liveSettle;
      ch.status = "done";
      ch.respondedAt = new Date();
      ch.draw = draw;
      ch.winner = draw ? undefined : iWin ? run.student : other.student;
      await ch.save();
      const otherGain = draw
        ? DUEL_REWARD.draw
        : iWin
          ? DUEL_REWARD.lose
          : DUEL_REWARD.win;
      await ArenaRun.updateOne(
        { _id: other._id },
        { $inc: { rating: otherGain } },
      );
      const [meUser, subj] = await Promise.all([
        User.findById(run.student).select("fullName").lean(),
        Subject.findById(ch.subject).select("name").lean(),
      ]);
      // Báo cho người về đích trước, nhìn từ phía bạn ấy.
      await notify(
        other.student,
        duelResult({
          live: true,
          result: draw ? "draw" : iWin ? "lose" : "win",
          opponentId: run.student,
          opponentName: meUser?.fullName,
          subject: subj?.name,
          myScore: other.score,
          theirScore: score,
          total: run.totalQuestions,
          mySeconds: other.durationSeconds,
          theirSeconds: durationSeconds,
          ratingGain: otherGain,
        }),
      );
    }

    // quy đổi ra điểm thưởng (5 lượt đầu mỗi ngày)
    const { dailyPaidRuns } = await getArenaConfig();
    const todayStart = new Date(dayStartMs(vnDayKey()));
    const doneToday = await ArenaRun.countDocuments({
      student: run.student,
      status: "done",
      createdAt: { $gte: todayStart },
    });
    let pointsEarned = 0;
    if (doneToday <= dailyPaidRuns) {
      pointsEarned = Math.round(gain / 4);
      if (pointsEarned > 0)
        await User.updateOne(
          { _id: run.student },
          { $inc: { points: pointsEarned } },
        );
    }

    // hạng trong tuần
    const { start, end } = weekRange(weekStartKey());
    const weekly = await boardFor({
      grade: run.grade,
      subject: run.subject,
      from: start,
      to: end,
      meId: run.student,
      limit: 3,
    });
    const tierBefore = tierInfo(before);
    const tierAfter = tierInfo(after);

    res.json({
      success: true,
      data: {
        score,
        total: run.totalQuestions,
        durationSeconds,
        maxCombo,
        gain,
        breakdown: {
          correct: score * 10,
          combo: comboBonus,
          speed: speedBonus,
          perfect: perfectBonus,
          duel: duelBonus,
        },
        pointsEarned,
        paidLeft: Math.max(0, dailyPaidRuns - doneToday),
        rating: after,
        tier: tierAfter,
        tierUp: tierAfter.key !== tierBefore.key ? tierAfter : null,
        weeklyRank: weekly.me?.rank || null,
        duel,
        review: run.answers.map((a) => ({
          question: a.question,
          correct: a.correct,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { overview, classmates, startRun, answer, fifty, finish };
