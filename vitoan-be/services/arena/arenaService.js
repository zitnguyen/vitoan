const mongoose = require("mongoose");
const Lesson = require("../../models/Lesson");
const Question = require("../../models/Question");
const User = require("../../models/User");
const ArenaRun = require("../../models/ArenaRun");
const ArenaChallenge = require("../../models/ArenaChallenge");
const ArenaSettlement = require("../../models/ArenaSettlement");
const { dedupeQuestions } = require("../../utils/dedupe");
const { vnDayKey, prevDayKey } = require("../../utils/checkin");
const { notify } = require("../../utils/notify");
const { challengeClosed, forfeitNotice, weeklyPrize } = require("./arenaNotices");
const { getArenaConfig } = require("./arenaConfig");
const Subject = require("../../models/Subject");
const Grade = require("../../models/Grade");
const Notification = require("../../models/Notification");

const ARENA_SIZE = 10;

const QUESTION_SECONDS = 30;

const CHOICE_TYPES = ["multiple_choice", "true_false", "listen_choice"];

const CREATOR_PLAY_MINUTES = 60;

const DUEL_REWARD = { win: 30, draw: 10, lose: 5 };

const TIERS = [
  { key: "dong", name: "Đồng", min: 0, emoji: "🥉" },
  { key: "bac", name: "Bạc", min: 150, emoji: "🥈" },
  { key: "vang", name: "Vàng", min: 400, emoji: "🥇" },
  { key: "bachkim", name: "Bạch kim", min: 800, emoji: "💠" },
  { key: "kimcuong", name: "Kim cương", min: 1500, emoji: "💎" },
];

function tierInfo(rating) {
  let idx = 0;
  TIERS.forEach((t, i) => {
    if (rating >= t.min) idx = i;
  });
  const cur = TIERS[idx];
  const next = TIERS[idx + 1] || null;
  return {
    ...cur,
    next: next
      ? {
          name: next.name,
          emoji: next.emoji,
          need: next.min - rating,
          min: next.min,
        }
      : null,
    progress: next
      ? Math.round(((rating - cur.min) / (next.min - cur.min)) * 100)
      : 100,
  };
}

function weekStartKey(date = new Date()) {
  const key = vnDayKey(date);
  const dow = new Date(`${key}T00:00:00Z`).getUTCDay(); // 0 = CN
  let k = key;
  for (let i = 0; i < (dow + 6) % 7; i++) k = prevDayKey(k);
  return k;
}

const dayStartMs = (key) =>
  new Date(`${key}T00:00:00Z`).getTime() - 7 * 3600 * 1000;

function weekRange(key) {
  return {
    start: new Date(dayStartMs(key)),
    end: new Date(dayStartMs(key) + 7 * 86400000),
  };
}

function prevWeekKey(key) {
  let k = key;
  for (let i = 0; i < 7; i++) k = prevDayKey(k);
  return k;
}

const publicQuestion = (q) => ({
  _id: q._id,
  type: q.type,
  text: q.text,
  audioText: q.audioText,
  imageUrl: q.imageUrl,
  choices: q.choices,
  choiceImages: q.choiceImages,
});

async function arenaPool(gradeId, subjectId, cfg) {
  cfg = cfg || (await getArenaConfig());
  const lessons = await Lesson.find({
    grade: gradeId,
    subject: subjectId,
    isPublished: true,
    arenaEnabled: { $ne: false },
  }).select("_id");
  const types = cfg.includeListening
    ? CHOICE_TYPES
    : CHOICE_TYPES.filter((t) => t !== "listen_choice");
  return dedupeQuestions(
    await Question.find({
      lesson: { $in: lessons.map((l) => l._id) },
      type: { $in: types },
      arenaExcluded: { $ne: true },
    }).lean(),
  );
}

const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

async function pickQuestions(gradeId, subjectId, n = ARENA_SIZE) {
  const cfg = await getArenaConfig();
  const pool = await arenaPool(gradeId, subjectId, cfg);
  if (pool.length < n) return null;
  const by = { easy: [], medium: [], hard: [] };
  for (const q of shuffle(pool)) (by[q.difficulty] || by.easy).push(q);
  const want = { easy: cfg.mixEasy, medium: cfg.mixMedium, hard: cfg.mixHard };
  const picked = [];
  for (const lv of ["easy", "medium", "hard"])
    picked.push(...by[lv].splice(0, want[lv]));
  const rest = shuffle([...by.easy, ...by.medium, ...by.hard]);
  while (picked.length < n && rest.length) picked.push(rest.pop());
  const rank = { easy: 0, medium: 1, hard: 2 };
  return picked
    .slice(0, n)
    .sort((a, b) => (rank[a.difficulty] ?? 0) - (rank[b.difficulty] ?? 0));
}

async function ratingOf(studentId) {
  const rows = await ArenaRun.aggregate([
    {
      $match: {
        student: new mongoose.Types.ObjectId(String(studentId)),
        status: { $ne: "playing" },
      },
    },
    {
      $group: {
        _id: null,
        r: { $sum: { $ifNull: ["$rating", { $multiply: ["$score", 10] }] } },
      },
    },
  ]);
  return rows[0]?.r || 0;
}

async function boardFor({ grade, subject, from, to, meId, limit = 10 }) {
  const match = {
    grade: new mongoose.Types.ObjectId(String(grade)),
    subject: new mongoose.Types.ObjectId(String(subject)),
    status: { $ne: "playing" },
  };
  if (from) match.createdAt = { $gte: from, $lt: to };
  const rows = await ArenaRun.aggregate([
    { $match: match },
    { $sort: { score: -1, durationSeconds: 1 } },
    {
      $group: {
        _id: "$student",
        score: { $first: "$score" },
        totalQuestions: { $first: "$totalQuestions" },
        durationSeconds: { $first: "$durationSeconds" },
        runs: { $sum: 1 },
      },
    },
    { $sort: { score: -1, durationSeconds: 1 } },
    {
      $lookup: {
        from: "users",
        localField: "_id",
        foreignField: "_id",
        as: "u",
      },
    },
    { $unwind: "$u" },
    { $match: { "u.isTest": { $ne: true } } },
  ]);
  const ranked = rows.map((r, i) => ({
    rank: i + 1,
    student: String(r._id),
    name: r.u.fullName,
    equippedFrame: r.u.equippedFrame || "",
    nameColor: r.u.nameColor || "",
    score: r.score,
    totalQuestions: r.totalQuestions,
    durationSeconds: r.durationSeconds,
    runs: r.runs,
    isMe: String(r._id) === String(meId),
  }));
  const me = ranked.find((r) => r.isMe) || null;
  return { top: ranked.slice(0, limit), me };
}

const ddmm = (key) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;

function weekLabel(key) {
  let end = key;
  for (let i = 0; i < 6; i++) end = nextDayKey(end);
  return `${ddmm(key)} – ${ddmm(end)}`;
}

function nextDayKey(key) {
  return new Date(new Date(`${key}T00:00:00Z`).getTime() + 86400000)
    .toISOString()
    .slice(0, 10);
}

async function settleWeek(grade, weekKey) {
  const existing = await ArenaSettlement.findOne({ weekKey, grade }).lean();
  if (existing) return existing;
  const { start, end } = weekRange(weekKey);
  if (end > new Date()) return null; // tuần chưa kết thúc
  const cfg = await getArenaConfig();
  const winners = [];
  let subjects = [];
  if (cfg.weeklyEnabled) {
    subjects = await ArenaRun.distinct("subject", {
      grade,
      createdAt: { $gte: start, $lt: end },
      status: { $ne: "playing" },
    });
    for (const subject of subjects) {
      const { top } = await boardFor({
        grade,
        subject,
        from: start,
        to: end,
        limit: 1000,
      });
      top
        .filter((r) => r.runs >= cfg.weeklyMinRuns)
        .slice(0, 3)
        .forEach((r, i) =>
          winners.push({
            student: r.student,
            subject,
            rank: i + 1,
            reward: cfg.weeklyRewards[i] || 0,
            score: r.score,
            totalQuestions: r.totalQuestions,
            durationSeconds: r.durationSeconds,
          }),
        );
    }
  }
  let doc;
  try {
    doc = await ArenaSettlement.create({
      weekKey,
      grade,
      skipped: !cfg.weeklyEnabled,
      winners,
    });
  } catch (err) {
    if (err.code === 11000)
      return ArenaSettlement.findOne({ weekKey, grade }).lean();
    throw err;
  }
  const subjectNames = Object.fromEntries(
    (
      await Subject.find({ _id: { $in: subjects } })
        .select("name")
        .lean()
    ).map((x) => [String(x._id), x.name]),
  );
  for (const w of winners) {
    if (w.reward > 0)
      await User.updateOne({ _id: w.student }, { $inc: { points: w.reward } });
    await notify(
      w.student,
      weeklyPrize({
        rank: w.rank,
        reward: w.reward,
        subject: subjectNames[String(w.subject)],
        weekLabel: weekLabel(weekKey),
      }),
    );
  }
  return doc.toObject();
}

const settleLastWeek = (grade) =>
  settleWeek(grade, prevWeekKey(weekStartKey()));

async function settleAllGrades() {
  const grades = await Grade.find().select("_id").lean();
  for (const g of grades) await settleLastWeek(g._id);
}

const closeInvites = (challengeId) =>
  Notification.updateMany(
    { "meta.challengeId": String(challengeId) },
    { $set: { "meta.closed": true } },
  );

async function finalizeAbandonedRun(runId) {
  const run = runId ? await ArenaRun.findById(runId) : null;
  if (!run || run.status !== "playing") return run;
  for (const id of run.questions) {
    if (!run.answers.some((a) => String(a.question) === String(id)))
      run.answers.push({
        question: id,
        selectedIndex: -1,
        correct: false,
        ms: QUESTION_SECONDS * 1000,
      });
  }
  run.score = run.answers.filter((a) => a.correct).length;
  run.durationSeconds = Math.round(
    run.answers.reduce((t, a) => t + a.ms, 0) / 1000,
  );
  run.rating = run.score * 10;
  run.status = "done";
  run.finishedAt = new Date();
  await run.save();
  return run;
}

async function settleForfeit(ch, winnerId, { minutes } = {}) {
  const winnerIsCreator = String(winnerId) === String(ch.creator);
  const loserId = winnerIsCreator ? ch.opponent : ch.creator;
  const r = await ArenaChallenge.updateOne(
    { _id: ch._id, status: "accepted" },
    {
      $set: {
        status: "done",
        winner: winnerId,
        draw: false,
        forfeit: true,
        respondedAt: new Date(),
      },
    },
  );
  if (!r.modifiedCount) return false;
  const loserRunId = winnerIsCreator ? ch.opponentRun : ch.creatorRun;
  const winnerRunId = winnerIsCreator ? ch.creatorRun : ch.opponentRun;
  await finalizeAbandonedRun(
    loserRunId ||
      (
        await ArenaRun.findOne({ challenge: ch._id, student: loserId })
          .select("_id")
          .lean()
      )?._id,
  );
  if (winnerRunId)
    await ArenaRun.updateOne(
      { _id: winnerRunId },
      { $inc: { rating: DUEL_REWARD.win } },
    );
  const [winner, loser, subj] = await Promise.all([
    User.findById(winnerId).select("fullName").lean(),
    loserId ? User.findById(loserId).select("fullName").lean() : null,
    Subject.findById(ch.subject).select("name").lean(),
  ]);
  await notify(
    winnerId,
    forfeitNotice({
      result: "win",
      live: ch.live,
      opponentId: loserId,
      opponentName: loser?.fullName,
      subject: subj?.name,
      minutes,
      ratingGain: DUEL_REWARD.win,
    }),
  );
  if (loserId)
    await notify(
      loserId,
      forfeitNotice({
        result: "lose",
        live: ch.live,
        opponentId: winnerId,
        opponentName: winner?.fullName,
        subject: subj?.name,
        minutes,
      }),
    );
  return true;
}

let lastSweep = 0;

async function sweepChallenges({ force = false } = {}) {
  if (!force && Date.now() - lastSweep < 30000) return;
  lastSweep = Date.now();
  const now = new Date();
  const cfg = await getArenaConfig();

  const stale = await ArenaChallenge.find({
    status: "waiting",
    $or: [
      { live: { $ne: true }, expiresAt: { $lt: now } },
      { live: true, expiresAt: { $lt: new Date(now.getTime() - 10 * 60000) } },
    ],
  })
    .select("_id")
    .lean();
  if (stale.length) {
    const ids = stale.map((c) => c._id);
    await ArenaRun.deleteMany({ challenge: { $in: ids }, status: "playing" });
    await ArenaChallenge.deleteMany({ _id: { $in: ids }, status: "waiting" });
  }

  // 2) Lời mời hết hạn mà chưa ai nhận → expired, báo cho người thách.
  const expired = await ArenaChallenge.find({
    status: "open",
    expiresAt: { $lt: now },
  })
    .populate("opponent", "fullName")
    .populate("subject", "name")
    .lean();
  for (const ch of expired) {
    const r = await ArenaChallenge.updateOne(
      { _id: ch._id, status: "open" },
      { $set: { status: "expired", respondedAt: now } },
    );
    if (!r.modifiedCount) continue;
    await closeInvites(ch._id);
    const hours =
      Math.max(
        1,
        Math.round((new Date(ch.expiresAt) - new Date(ch.updatedAt)) / 3600000),
      ) || cfg.challengeHours;
    await notify(
      ch.creator,
      challengeClosed({
        reason: "expired",
        opponentId: ch.opponent?._id,
        opponentName: ch.opponent?.fullName,
        subject: ch.subject?.name,
        hours,
      }),
    );
  }

  // 3) Đã nhận lời nhưng không chơi xong đúng hạn.
  const late = await ArenaChallenge.find({
    status: "accepted",
    expiresAt: { $lt: now },
  }).lean();
  for (const ch of late) {
    if (!ch.live) {
      await settleForfeit(ch, ch.creator, { minutes: cfg.playMinutes });
      continue;
    }
    const [a, b] = await Promise.all([
      ArenaRun.findById(ch.creatorRun).select("status").lean(),
      ArenaRun.findById(ch.opponentRun).select("status").lean(),
    ]);
    const aDone = a?.status === "done";
    const bDone = b?.status === "done";
    if (aDone !== bDone) {
      await settleForfeit(ch, aDone ? ch.creator : ch.opponent);
    } else if (!aDone && !bDone) {
      // cả hai cùng bỏ → không tính thắng thua
      const r = await ArenaChallenge.updateOne(
        { _id: ch._id, status: "accepted" },
        { $set: { status: "expired", respondedAt: now } },
      );
      if (r.modifiedCount)
        await Promise.all([
          finalizeAbandonedRun(ch.creatorRun),
          finalizeAbandonedRun(ch.opponentRun),
        ]);
    }
  }
}

const startPayload = (run, qs) => ({
  runId: run._id,
  total: run.questions.length,
  secondsPerQuestion: QUESTION_SECONDS,
  questions: run.questions.map((id) =>
    publicQuestion(qs.find((q) => String(q._id) === String(id))),
  ),
});

async function loadRun(req, res) {
  const run = await ArenaRun.findOne({
    _id: req.params.id,
    student: req.user._id,
  });
  if (!run || run.status !== "playing") {
    res
      .status(404)
      .json({ success: false, message: "Lượt thi này không còn nữa" });
    return null;
  }
  return run;
}

const LIVE_WAIT_SECONDS = 120;

async function dropWaitingLive(studentId) {
  const old = await ArenaChallenge.find({
    creator: studentId,
    live: true,
    status: "waiting",
  });
  for (const c of old) {
    await ArenaRun.deleteMany({ challenge: c._id, status: "playing" });
    await ArenaChallenge.deleteOne({ _id: c._id });
  }
}

const progressOf = (run) => ({
  answered: run?.answers?.length || 0,
  score: run?.answers?.filter((a) => a.correct).length || 0,
  done: run?.status === "done",
});

module.exports = {
  ARENA_SIZE,
  CHOICE_TYPES,
  CREATOR_PLAY_MINUTES,
  DUEL_REWARD,
  LIVE_WAIT_SECONDS,
  QUESTION_SECONDS,
  TIERS,
  arenaPool,
  boardFor,
  closeInvites,
  dayStartMs,
  dropWaitingLive,
  loadRun,
  pickQuestions,
  prevWeekKey,
  progressOf,
  ratingOf,
  settleAllGrades,
  settleForfeit,
  settleLastWeek,
  settleWeek,
  startPayload,
  sweepChallenges,
  tierInfo,
  weekLabel,
  weekRange,
  weekStartKey,
};
