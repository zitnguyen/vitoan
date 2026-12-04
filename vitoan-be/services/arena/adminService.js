// ============================================================================
// ĐẤU TRƯỜNG — TRANG QUẢN TRỊ: tổng quan, cấu hình, kho câu hỏi, chốt giải tuần.
// ============================================================================
const Grade = require("../../models/Grade");
const Subject = require("../../models/Subject");
const Chapter = require("../../models/Chapter");
const Lesson = require("../../models/Lesson");
const Question = require("../../models/Question");
const ArenaChallenge = require("../../models/ArenaChallenge");
const ArenaRun = require("../../models/ArenaRun");
const ArenaSettlement = require("../../models/ArenaSettlement");
const ArenaConfig = require("../../models/ArenaConfig");
const { badRequest, notFound } = require("../../utils/httpError");
const { getArenaConfig, clearArenaConfigCache, sanitizeArenaConfig } = require("./arenaConfig");
const { CHOICE_TYPES, ARENA_SIZE } = require("./constants");
const { weekStartKey, weekRange, weekLabel } = require("./arenaTime");
const { arenaPool, pickQuestions } = require("./questionService");
const { boardFor, settleAllGrades } = require("./leaderboardService");
const { sweepChallenges } = require("./cleanupService");

const STATS_DAYS = 7; // số liệu "7 ngày qua"
const RECENT_LIMIT = 20;
const HISTORY_LIMIT = 30;
const BOARD_LIMIT = 1000; // lấy hết người chơi trong tuần để đếm
const DIFF_LABEL = { easy: "Dễ", medium: "Trung bình", hard: "Khó" };
const STATUS_LABEL = {
  waiting: "Người thách đang chơi",
  open: "Chờ bạn nhận lời",
  accepted: "Đang đấu",
  done: "Đã có kết quả",
  declined: "Bị từ chối",
  expired: "Hết hạn",
  cancelled: "Đã huỷ",
};

// Loại câu đang được dùng (câu nghe chỉ khi bật trong cấu hình).
const usableTypes = (cfg) => (cfg.includeListening ? CHOICE_TYPES : CHOICE_TYPES.filter((t) => t !== "listen_choice"));

// Bảng xếp hạng tuần này của từng lớp × môn (top 3 đủ điều kiện nhận thưởng).
async function weeklyStandings(cfg, start, end) {
  const [grades, subjects] = await Promise.all([Grade.find().sort({ order: 1 }).select("name").lean(), Subject.find().select("name").lean()]);
  const live = [];
  for (const g of grades) {
    const subs = await ArenaRun.distinct("subject", { grade: g._id, createdAt: { $gte: start, $lt: end }, status: { $ne: "playing" } });
    for (const sub of subs) {
      const { top } = await boardFor({ grade: g._id, subject: sub, from: start, to: end, limit: BOARD_LIMIT });
      const eligible = top.filter((r) => r.runs >= cfg.weeklyMinRuns);
      live.push({
        grade: g.name,
        subject: subjects.find((x) => String(x._id) === String(sub))?.name || "?",
        players: top.length,
        eligible: eligible.length,
        top: eligible.slice(0, 3).map((r, i) => ({ rank: i + 1, name: r.name, score: r.score, totalQuestions: r.totalQuestions, durationSeconds: r.durationSeconds, runs: r.runs, reward: cfg.weeklyRewards[i] || 0 })),
      });
    }
  }
  return live;
}

const historyRow = (d) => ({
  _id: d._id,
  weekKey: d.weekKey,
  label: weekLabel(d.weekKey),
  grade: d.grade?.name || "(chưa rõ lớp)",
  skipped: !!d.skipped,
  settledAt: d.createdAt,
  winners: d.winners.map((w) => ({ rank: w.rank, reward: w.reward, name: w.student?.fullName || "?", subject: w.subject?.name || "?", score: w.score, totalQuestions: w.totalQuestions })),
});

const challengeRow = (c) => ({
  _id: c._id,
  status: c.status,
  statusLabel: c.forfeit ? "Có kết quả (một bên bỏ dở)" : STATUS_LABEL[c.status] || c.status,
  live: !!c.live,
  createdAt: c.createdAt,
  updatedAt: c.updatedAt,
  expiresAt: c.expiresAt,
  grade: c.grade?.name,
  subject: c.subject?.name,
  creator: c.creator?.fullName,
  opponent: c.opponent?.fullName || "Cả lớp",
  winner: c.status !== "done" ? "" : c.draw ? "Hoà" : c.winner?.fullName || "",
});

// Tổng quan: cấu hình, số trận theo trạng thái, lượt chơi 7 ngày, BXH tuần, lịch sử chốt giải.
async function overview() {
  const cfg = await getArenaConfig();
  const since = new Date(Date.now() - STATS_DAYS * 24 * 60 * 60 * 1000);
  const wk = weekStartKey();
  const { start, end } = weekRange(wk);
  const [byStatus, runs7, players7, recent, settlements] = await Promise.all([
    ArenaChallenge.aggregate([{ $match: { live: { $ne: true } } }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    ArenaRun.countDocuments({ createdAt: { $gte: since }, status: { $ne: "playing" } }),
    ArenaRun.distinct("student", { createdAt: { $gte: since }, status: { $ne: "playing" } }),
    ArenaChallenge.find({ status: { $ne: "waiting" } }).sort({ updatedAt: -1 }).limit(RECENT_LIMIT).populate("creator opponent winner", "fullName").populate("subject", "name").populate("grade", "name").lean(),
    ArenaSettlement.find().sort({ weekKey: -1, createdAt: -1 }).limit(HISTORY_LIMIT).populate("grade", "name order").populate("winners.student", "fullName").populate("winners.subject", "name").lean(),
  ]);
  return {
    config: cfg,
    week: { weekKey: wk, label: weekLabel(wk), startsAt: start, endsAt: end },
    challenges: Object.fromEntries(byStatus.map((x) => [x._id, x.n])),
    runs7,
    players7: players7.length,
    standings: await weeklyStandings(cfg, start, end),
    history: settlements.map(historyRow),
    recent: recent.map(challengeRow),
  };
}

// Kho câu của một lớp + môn: từng chủ đề → từng bài kèm số câu dùng được theo độ khó.
async function poolOverview({ grade, subject }) {
  if (!grade || !subject) throw badRequest("Thiếu lớp hoặc môn");
  const cfg = await getArenaConfig();
  const types = usableTypes(cfg);
  const [chapters, lessons] = await Promise.all([
    Chapter.find({ grade, subject }).sort({ semester: 1, order: 1 }).select("title order semester").lean(),
    Lesson.find({ grade, subject }).sort({ order: 1 }).select("title chapter order isPublished arenaEnabled").lean(),
  ]);
  const usable = { $and: [{ $in: ["$type", types] }, { $ne: ["$arenaExcluded", true] }] };
  const usableWith = (difficulty) => ({ $sum: { $cond: [{ $and: [...usable.$and, { $eq: ["$difficulty", difficulty] }] }, 1, 0] } });
  const counts = await Question.aggregate([
    { $match: { lesson: { $in: lessons.map((l) => l._id) } } },
    {
      $group: {
        _id: "$lesson",
        total: { $sum: 1 },
        usable: { $sum: { $cond: [usable, 1, 0] } },
        excluded: { $sum: { $cond: [{ $eq: ["$arenaExcluded", true] }, 1, 0] } },
        easy: usableWith("easy"),
        medium: usableWith("medium"),
        hard: usableWith("hard"),
      },
    },
  ]);
  const C = new Map(counts.map((c) => [String(c._id), c]));
  const pool = await arenaPool(grade, subject, cfg);
  const by = { easy: 0, medium: 0, hard: 0 };
  pool.forEach((q) => (by[q.difficulty] = (by[q.difficulty] || 0) + 1));

  const lessonRow = (l) => {
    const c = C.get(String(l._id)) || {};
    return { _id: l._id, title: l.title, isPublished: l.isPublished !== false, arenaEnabled: l.arenaEnabled !== false, total: c.total || 0, usable: c.usable || 0, excluded: c.excluded || 0, easy: c.easy || 0, medium: c.medium || 0, hard: c.hard || 0 };
  };
  const groups = chapters.map((ch) => ({ _id: ch._id, title: ch.title, semester: ch.semester, lessons: lessons.filter((l) => String(l.chapter) === String(ch._id)).map(lessonRow) }));
  const loose = lessons.filter((l) => !l.chapter || !chapters.some((ch) => String(ch._id) === String(l.chapter)));
  if (loose.length) groups.push({ _id: "none", title: "Bài chưa thuộc chủ đề", lessons: loose.map(lessonRow) });
  return {
    groups,
    pool: { total: pool.length, ...by },
    mix: { easy: cfg.mixEasy, medium: cfg.mixMedium, hard: cfg.mixHard },
    includeListening: cfg.includeListening,
    enough: pool.length >= ARENA_SIZE,
  };
}

// Câu hỏi của một bài, đánh dấu câu nào dùng được cho đấu trường và lý do nếu không.
async function poolQuestions(lessonId) {
  const types = usableTypes(await getArenaConfig());
  const qs = await Question.find({ lesson: lessonId }).sort({ order: 1, createdAt: 1 }).lean();
  return qs.map((q) => ({
    _id: q._id,
    text: q.text,
    type: q.type,
    difficulty: q.difficulty,
    difficultyLabel: DIFF_LABEL[q.difficulty] || "Dễ",
    imageUrl: q.imageUrl,
    choices: q.choices,
    correctIndex: q.correctIndex,
    correctText: q.correctText,
    arenaExcluded: !!q.arenaExcluded,
    typeOk: types.includes(q.type),
    reason: types.includes(q.type) ? "" : q.type === "listen_choice" ? "Câu nghe (đang tắt trong cấu hình)" : "Câu điền / chọn nhiều không dùng cho đấu trường",
  }));
}

// Bật / tắt nhiều bài khỏi kho đấu trường.
async function setLessonsEnabled(ids, enabled) {
  const list = Array.isArray(ids) ? ids : [];
  if (!list.length) throw badRequest("Chưa chọn bài nào");
  const r = await Lesson.updateMany({ _id: { $in: list } }, { $set: { arenaEnabled: !!enabled } });
  return { modified: r.modifiedCount };
}

// Loại / đưa lại một câu vào kho đấu trường.
async function setQuestionExcluded(id, excluded) {
  const q = await Question.findByIdAndUpdate(id, { $set: { arenaExcluded: !!excluded } }, { returnDocument: "after" }).select("arenaExcluded");
  if (!q) throw notFound("Không tìm thấy câu hỏi");
  return q;
}

// Xem thử một đề 10 câu như học sinh sẽ nhận.
async function sampleQuestions({ grade, subject }) {
  const qs = await pickQuestions(grade, subject);
  if (!qs) throw badRequest("Chưa đủ 10 câu dùng được để tạo đề");
  const lessons = new Map((await Lesson.find({ _id: { $in: qs.map((q) => q.lesson) } }).select("title").lean()).map((l) => [String(l._id), l.title]));
  return qs.map((q) => ({ _id: q._id, text: q.text, imageUrl: q.imageUrl, choices: q.choices, correctIndex: q.correctIndex, difficultyLabel: DIFF_LABEL[q.difficulty] || "Dễ", lesson: lessons.get(String(q.lesson)) || "", lessonId: q.lesson }));
}

// Lưu cấu hình (thời hạn thách đấu, giải tuần, tỉ lệ dễ/vừa/khó...) rồi xoá cache.
async function updateConfig(admin, body) {
  const { value, error } = sanitizeArenaConfig(body);
  if (error) throw badRequest(error);
  const doc = await ArenaConfig.findOneAndUpdate({ key: "main" }, { $set: { ...value, updatedBy: admin._id } }, { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }).lean();
  clearArenaConfigCache();
  return doc;
}

// Chốt giải ngay (không chờ job 5 phút).
async function settleNow() {
  await sweepChallenges({ force: true });
  await settleAllGrades();
}

module.exports = { overview, poolOverview, poolQuestions, setLessonsEnabled, setQuestionExcluded, sampleQuestions, updateConfig, settleNow };
