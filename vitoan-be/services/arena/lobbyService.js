// ============================================================================
// SẢNH ĐẤU TRƯỜNG: bậc hạng, thống kê, bảng xếp hạng, lời thách đang chờ, thông báo.
// ============================================================================
const User = require("../../models/User");
const ArenaRun = require("../../models/ArenaRun");
const ArenaChallenge = require("../../models/ArenaChallenge");
const ArenaSettlement = require("../../models/ArenaSettlement");
const Notification = require("../../models/Notification");
const { getArenaConfig } = require("./arenaConfig");
const { gradeOf } = require("./runService");
const { ratingOf, tierInfo } = require("./scoringService");
const { boardFor, settleLastWeek } = require("./leaderboardService");
const { sweepChallenges } = require("./cleanupService");
const { weekStartKey, weekRange, prevWeekKey, weekLabel, todayStart } = require("./arenaTime");
const {
  ARENA_SIZE,
  QUESTION_SECONDS,
  DUEL_REWARD,
  TIERS,
  CLASSMATES_LIMIT,
  INCOMING_LIMIT,
  MY_CHALLENGES_LIMIT,
  ARENA_NOTES_LIMIT,
  ARENA_NOTE_TYPES,
} = require("./constants");

const same = (a, b) => String(a) === String(b);

// Lời thách đang chờ em (gửi riêng cho em hoặc cho cả lớp).
const incomingQuery = (grade, me, now) =>
  ArenaChallenge.find({
    grade,
    status: "open",
    expiresAt: { $gt: now },
    creator: { $ne: me },
    skippedBy: { $ne: me },
    $or: [{ opponent: me }, { opponent: { $exists: false } }, { opponent: null }],
  })
    .sort({ createdAt: -1 })
    .limit(INCOMING_LIMIT)
    .populate("creator", "fullName equippedFrame nameColor")
    .populate("creatorRun", "score durationSeconds")
    .populate("subject", "name")
    .lean();

// Các trận thách đấu gần đây của em.
const myChallengesQuery = (me) =>
  ArenaChallenge.find({ $or: [{ creator: me }, { opponent: me }], status: { $ne: "waiting" } })
    .sort({ updatedAt: -1 })
    .limit(MY_CHALLENGES_LIMIT)
    .populate("creator", "fullName")
    .populate("opponent", "fullName")
    .populate("creatorRun", "score durationSeconds")
    .populate("opponentRun", "score durationSeconds")
    .populate("subject", "name")
    .lean();

// Dữ liệu cho trang sảnh đấu trường.
async function buildOverview(user, subject) {
  const grade = gradeOf(user);
  const me = user._id;
  const cfg = await getArenaConfig();
  await sweepChallenges(); // dọn thách đấu quá hạn
  await settleLastWeek(grade); // chốt giải tuần trước nếu chưa chốt

  const rating = await ratingOf(me);
  const now = new Date();
  const wk = weekStartKey();
  const { start, end } = weekRange(wk);

  const [weekly, allTime, myRuns, runsToday, incoming, mine, lastSettlement, arenaNotes, allDuels] = await Promise.all([
    subject ? boardFor({ grade, subject, from: start, to: end, meId: me }) : { top: [], me: null },
    subject ? boardFor({ grade, subject, meId: me }) : { top: [], me: null },
    ArenaRun.find({ student: me, status: { $ne: "playing" } }).select("score totalQuestions mode challenge").lean(),
    ArenaRun.countDocuments({ student: me, status: "done", createdAt: { $gte: todayStart() } }),
    incomingQuery(grade, me, now),
    myChallengesQuery(me),
    ArenaSettlement.findOne({ weekKey: prevWeekKey(wk), grade }).lean(),
    Notification.find({ user: me, type: { $in: ARENA_NOTE_TYPES } }).sort({ createdAt: -1 }).limit(ARENA_NOTES_LIMIT).lean(),
    ArenaChallenge.find({ status: "done", $or: [{ creator: me }, { opponent: me }] }).select("winner draw").lean(),
  ]);

  const wins = allDuels.filter((c) => same(c.winner, me)).length;
  const draws = allDuels.filter((c) => c.draw).length;
  const best = myRuns.reduce((m, r) => Math.max(m, r.score), 0);

  return {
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
      losses: allDuels.length - wins - draws,
      draws,
      runsToday,
      paidLeft: Math.max(0, cfg.dailyPaidRuns - runsToday),
    },
    weekly: { weekKey: wk, startsAt: start, endsAt: end, label: weekLabel(wk), ...weekly },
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
      const iAmCreator = same(c.creator._id, me);
      const myRun = iAmCreator ? c.creatorRun : c.opponentRun;
      const theirRun = iAmCreator ? c.opponentRun : c.creatorRun;
      return {
        _id: c._id,
        subject: c.subject?.name,
        vs: iAmCreator ? c.opponent?.fullName || "Cả lớp" : c.creator.fullName,
        iAmCreator,
        direct: !!c.opponent,
        live: !!c.live,
        forfeit: !!c.forfeit,
        expiresAt: c.expiresAt,
        status: c.status,
        result: c.status !== "done" ? null : c.draw ? "draw" : same(c.winner, me) ? "win" : "lose",
        myScore: myRun?.score ?? null,
        theirScore: theirRun?.score ?? null,
      };
    }),
    lastWeek: lastSettlement
      ? {
          weekKey: lastSettlement.weekKey,
          label: weekLabel(lastSettlement.weekKey),
          skipped: !!lastSettlement.skipped,
          mine: lastSettlement.winners.filter((w) => same(w.student, me)),
          total: lastSettlement.winners.length,
        }
      : null,
  };
}

// Danh sách bạn cùng lớp để chọn thách đấu.
async function listClassmates(user) {
  const grade = user.grade?._id || user.grade;
  const users = await User.find({ role: "Student", grade, isActive: true, _id: { $ne: user._id }, isTest: { $ne: true } })
    .select("fullName avatarUrl equippedFrame")
    .sort({ fullName: 1 })
    .limit(CLASSMATES_LIMIT)
    .lean();
  return users.map((u) => ({ id: String(u._id), name: u.fullName, avatarUrl: u.avatarUrl || "", equippedFrame: u.equippedFrame || "" }));
}

module.exports = { buildOverview, listClassmates };
