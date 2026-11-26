const mongoose = require("mongoose");
const Lesson = require("../models/Lesson");
const Question = require("../models/Question");
const User = require("../models/User");
const ArenaRun = require("../models/ArenaRun");
const ArenaChallenge = require("../models/ArenaChallenge");
const ArenaSettlement = require("../models/ArenaSettlement");
const { gradeAnswer } = require("../utils/grading");
const { dedupeQuestions } = require("../utils/dedupe");
const { vnDayKey, prevDayKey } = require("../utils/checkin");
const { notify } = require("../utils/notify");
const {
  challengeReceived,
  challengeClosed,
  forfeitNotice,
  duelResult,
  weeklyPrize,
} = require("../utils/arenaNotices");
const { getArenaConfig } = require("../utils/arenaConfig");
const Subject = require("../models/Subject");
const Grade = require("../models/Grade");
const Notification = require("../models/Notification");

const ARENA_SIZE = 10;
const QUESTION_SECONDS = 30;
const CHOICE_TYPES = ["multiple_choice", "true_false", "listen_choice"];
// Các con số có thể chỉnh (thời hạn thách đấu, số lượt tính điểm thưởng/ngày, giải tuần…) nằm ở ArenaConfig,
// admin chỉnh tại Quản trị → Đấu trường. Xem utils/arenaConfig.js.
const CREATOR_PLAY_MINUTES = 60; // người thách phải chơi xong lượt của mình trong 1 giờ, quá hạn thì lời mời bị xoá
const DUEL_REWARD = { win: 30, draw: 10, lose: 5 }; // điểm xếp hạng cộng thêm theo kết quả trận

// Hạng (league) theo tổng điểm xếp hạng tích luỹ.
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

// ---------- thời gian (giờ Việt Nam) ----------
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

// Kho câu đấu trường của một lớp + môn: câu trắc nghiệm thuộc các bài đã xuất bản và đang BẬT cho đấu trường,
// trừ câu admin loại riêng. Câu nghe chỉ dùng khi cấu hình cho phép.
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

// Bốc đề 10 câu theo tỉ lệ dễ / trung bình / khó trong cấu hình; mức nào thiếu câu thì bù bằng câu mức khác.
// Đề sắp từ dễ đến khó để bé khởi động nhẹ nhàng.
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

// Bảng xếp hạng theo khoảng thời gian: mỗi bạn lấy lượt tốt nhất (nhiều câu đúng → nhanh hơn).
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

// Chốt giải đấu của một tuần cho một lớp (đúng một lần, kể cả khi nhiều request chạy cùng lúc).
// Mỗi môn: xếp theo lượt tốt nhất (nhiều câu đúng hơn → nhanh hơn), chỉ xét bạn thi đủ số lượt tối thiểu,
// top 3 nhận điểm thưởng theo cấu hình. Tuần đó admin tắt giải → ghi nhận "skipped", không trao thưởng.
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

// Chạy định kỳ (utils/arenaJobs.js): chốt tuần trước cho mọi lớp — không phụ thuộc có ai mở trang hay không.
async function settleAllGrades() {
  const grades = await Grade.find().select("_id").lean();
  for (const g of grades) await settleLastWeek(g._id);
}

// ====================== DỌN THÁCH ĐẤU QUÁ HẠN ======================
// Đánh dấu đã đóng cho các thông báo "X thách đấu em" của một lời mời → ẩn nút "Nhận thách đấu".
const closeInvites = (challengeId) =>
  Notification.updateMany(
    { "meta.challengeId": String(challengeId) },
    { $set: { "meta.closed": true } },
  );

// Lượt thi bị bỏ dở: câu chưa làm tính sai, chốt điểm (không có thưởng combo/tốc độ/trận đấu).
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

// Một bên bỏ dở → bên kia thắng. Dùng chung cho thách đấu và đấu trực tiếp.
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
// Dọn các thách đấu quá hạn. Chạy định kỳ mỗi vài phút và trước khi mở trang Đấu trường (tối đa 1 lần/30 giây).
async function sweepChallenges({ force = false } = {}) {
  if (!force && Date.now() - lastSweep < 30000) return;
  lastSweep = Date.now();
  const now = new Date();
  const cfg = await getArenaConfig();

  // 1) Người thách không chơi xong lượt đầu / phòng chờ đấu trực tiếp bỏ trống → xoá hẳn (chưa ai được mời).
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
    // số giờ đã chờ = từ lúc lời mời được gửi (lần lưu cuối khi chuyển sang "open") tới hạn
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

// ---------- GET /arena/overview?subject= ----------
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

    // thắng / thua / hoà tính trên TẤT CẢ các trận, không chỉ 8 trận gần nhất đang hiển thị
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

// ---------- GET /arena/classmates ----------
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

const startPayload = (run, qs) => ({
  runId: run._id,
  total: run.questions.length,
  secondsPerQuestion: QUESTION_SECONDS,
  questions: run.questions.map((id) =>
    publicQuestion(qs.find((q) => String(q._id) === String(id))),
  ),
});

// ---------- POST /arena/runs  { subject } hoặc { challengeId } ----------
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
      // Nhận lời nguyên tử: hai bạn cùng bấm nhận một lời "thách cả lớp" thì chỉ một bạn được.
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

// ---------- POST /arena/challenges  { subject, opponent? } — người thách chơi trước ----------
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

// ---------- POST /arena/runs/:id/answer { question, selectedIndex, ms } ----------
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

// ---------- POST /arena/runs/:id/fifty { question } — quyền trợ giúp 50:50, 1 lần/lượt ----------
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

// ---------- POST /arena/runs/:id/finish ----------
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
    let liveSettle = null; // trận trực tiếp: hồ sơ để chốt kết quả sau khi lưu lượt thi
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
          // Lượt của người thách xong → lời mời mới thật sự được gửi, bắt đầu tính hạn nhận lời.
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
          // Báo cho người thách, nhìn từ phía người thách: iWin là người nhận thách thắng → người thách thua.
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
        // Trường hợp còn lại (trận đã bị huỷ/chốt do quá hạn) → lượt này tính như luyện nhanh, không có thưởng trận đấu.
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

// ====================== ĐẤU TRỰC TIẾP (realtime) ======================
// Ghép cặp: ai bấm "Tìm đối thủ" trước sẽ chờ; người sau cùng lớp, cùng môn vào là ghép luôn.
// Hai bạn chơi cùng bộ 10 câu, cùng lúc; trang làm bài hỏi /arena/live/:id mỗi ~1,5 giây để thấy tiến độ của nhau.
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

// ---------- POST /arena/live { subject } ----------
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

    // 1) có bạn đang chờ → ghép luôn (cập nhật nguyên tử để hai người không cùng nhận 1 bạn)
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

const progressOf = (run) => ({
  answered: run?.answers?.length || 0,
  score: run?.answers?.filter((a) => a.correct).length || 0,
  done: run?.status === "done",
});

// ---------- GET /arena/live/:id ----------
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
      // Đang chơi chỉ cho biết bạn kia đã làm bao nhiêu câu — không lộ số câu đúng (chỉ hiện khi trận đã xong).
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

// ---------- DELETE /arena/live/:id — huỷ khi đang chờ ghép cặp ----------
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

// ---------- POST /arena/challenges/:id/decline — bạn được mời riêng từ chối; thách cả lớp thì "bỏ qua" ----------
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

// ---------- DELETE /arena/challenges/:id — người thách rút lời mời khi chưa ai nhận ----------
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

module.exports = {
  overview,
  classmates,
  startRun,
  createChallenge,
  declineChallenge,
  cancelChallenge,
  answer,
  fifty,
  finish,
  liveQueue,
  liveStatus,
  liveCancel,
  // dùng cho tác vụ định kỳ và trang quản trị
  arenaPool,
  pickQuestions,
  CHOICE_TYPES,
  sweepChallenges,
  settleAllGrades,
  settleWeek,
  boardFor,
  weekStartKey,
  prevWeekKey,
  weekRange,
  weekLabel,
};
