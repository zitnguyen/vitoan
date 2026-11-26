const Grade = require("../models/Grade");
const Subject = require("../models/Subject");
const Chapter = require("../models/Chapter");
const Lesson = require("../models/Lesson");
const Question = require("../models/Question");
const Comment = require("../models/Comment");
const Reward = require("../models/Reward");
const RewardRedemption = require("../models/RewardRedemption");
const Notification = require("../models/Notification");
const Broadcast = require("../models/Broadcast");
const User = require("../models/User");
const ArenaChallenge = require("../models/ArenaChallenge");
const ArenaRun = require("../models/ArenaRun");
const ArenaSettlement = require("../models/ArenaSettlement");
const ArenaConfig = require("../models/ArenaConfig");
const { getArenaConfig, clearArenaConfigCache, sanitizeArenaConfig } = require("../utils/arenaConfig");

const PAGE = 20;
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ---------- Lớp & Môn ----------
async function catalog(req, res, next) {
  try {
    const [grades, subjects, chByGrade, chBySubject, lessonByGrade, students] = await Promise.all([
      Grade.find().sort({ order: 1 }).lean(),
      Subject.find().sort({ name: 1 }).lean(),
      Chapter.aggregate([{ $group: { _id: "$grade", n: { $sum: 1 } } }]),
      Chapter.aggregate([{ $group: { _id: "$subject", n: { $sum: 1 } } }]),
      Lesson.aggregate([
        { $lookup: { from: "chapters", localField: "chapter", foreignField: "_id", as: "c" } },
        { $unwind: "$c" },
        { $group: { _id: "$c.grade", n: { $sum: 1 } } },
      ]),
      User.aggregate([{ $match: { role: "Student" } }, { $group: { _id: "$grade", n: { $sum: 1 } } }]),
    ]);
    const m = (arr) => new Map(arr.map((x) => [String(x._id), x.n]));
    const cg = m(chByGrade);
    const cs = m(chBySubject);
    const lg = m(lessonByGrade);
    const st = m(students);
    res.json({
      success: true,
      data: {
        grades: grades.map((g) => ({ ...g, chapters: cg.get(String(g._id)) || 0, lessons: lg.get(String(g._id)) || 0, students: st.get(String(g._id)) || 0 })),
        subjects: subjects.map((s) => ({ ...s, chapters: cs.get(String(s._id)) || 0 })),
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------- Bình luận ----------
async function listComments(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const filter = {};
    if (req.query.q) {
      const re = new RegExp(escapeRe(req.query.q.trim()), "i");
      const users = await User.find({ $or: [{ fullName: re }, { username: re }] }).select("_id").limit(200).lean();
      filter.$or = [{ text: re }, { user: { $in: users.map((u) => u._id) } }];
    }
    const [items, total] = await Promise.all([
      Comment.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * PAGE)
        .limit(PAGE)
        .populate("user", "fullName username avatarUrl")
        .populate("lesson", "title")
        .lean(),
      Comment.countDocuments(filter),
    ]);
    res.json({
      success: true,
      data: items.map((c) => ({ ...c, likeCount: (c.likes || []).length, likes: undefined })),
      total,
      pages: Math.max(1, Math.ceil(total / PAGE)),
    });
  } catch (err) {
    next(err);
  }
}

async function bulkDeleteComments(req, res, next) {
  try {
    const ids = Array.isArray(req.body.ids) ? req.body.ids : [];
    const r = await Comment.deleteMany({ _id: { $in: ids } });
    res.json({ success: true, data: { deleted: r.deletedCount } });
  } catch (err) {
    next(err);
  }
}

// ---------- Đơn đổi quà ----------
async function listRedemptions(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.kind === "physical") {
      filter.reward = { $in: await Reward.find({ type: "other" }).distinct("_id") };
    }
    if (req.query.q) {
      const re = new RegExp(escapeRe(req.query.q.trim()), "i");
      const users = await User.find({ $or: [{ fullName: re }, { username: re }] }).select("_id").limit(200).lean();
      filter.student = { $in: users.map((u) => u._id) };
    }
    const [items, total, pending] = await Promise.all([
      RewardRedemption.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * PAGE)
        .limit(PAGE)
        .populate("student", "fullName username")
        .populate("reward", "name type icon")
        .lean(),
      RewardRedemption.countDocuments(filter),
      RewardRedemption.countDocuments({ status: "pending" }),
    ]);
    res.json({ success: true, data: items, total, pending, pages: Math.max(1, Math.ceil(total / PAGE)) });
  } catch (err) {
    next(err);
  }
}

async function updateRedemption(req, res, next) {
  try {
    const { status, note } = req.body;
    const patch = {};
    if (status !== undefined) {
      if (!["pending", "done", "cancelled"].includes(status)) return res.status(400).json({ success: false, message: "Trạng thái không hợp lệ" });
      patch.status = status;
    }
    if (note !== undefined) patch.note = String(note).slice(0, 300);
    const r = await RewardRedemption.findByIdAndUpdate(req.params.id, patch, { returnDocument: "after" }).populate("reward", "name costPoints type");
    if (!r) return res.status(404).json({ success: false, message: "Không tìm thấy đơn" });
    // Huỷ đơn thì hoàn điểm cho em (chỉ một lần).
    if (status === "cancelled" && !r.refunded) {
      await User.updateOne({ _id: r.student }, { $inc: { points: r.pointsSpent } });
      r.refunded = true;
      await r.save();
    }
    if (status === "done" && r.reward?.type === "other") {
      await Notification.create({ user: r.student, type: "gift", icon: "gift", title: `Quà “${r.reward.name}” đã sẵn sàng`, body: "Thầy cô đã duyệt đơn đổi quà của em.", link: "/doi-qua" });
    }
    res.json({ success: true, data: r });
  } catch (err) {
    next(err);
  }
}

// ---------- Thông báo chung ----------
async function listBroadcasts(req, res, next) {
  try {
    const items = await Broadcast.find().sort({ createdAt: -1 }).limit(50).populate("grade", "name").lean();
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
}

async function sendBroadcast(req, res, next) {
  try {
    const title = String(req.body.title || "").trim();
    if (!title) return res.status(400).json({ success: false, message: "Nhập tiêu đề thông báo" });
    const body = String(req.body.body || "").trim().slice(0, 500);
    const ICON_KEYS = ["megaphone", "party", "gift", "books", "swords", "star", "trophy", "clock"];
    const icon = ICON_KEYS.includes(req.body.icon) ? req.body.icon : "megaphone";
    let link = String(req.body.link || "").trim();
    if (link && !link.startsWith("/")) return res.status(400).json({ success: false, message: "Liên kết phải là đường dẫn trong web, bắt đầu bằng “/” (vd /dau-truong)" });
    link = link.slice(0, 200);
    const filter = { role: "Student", isActive: { $ne: false } };
    if (req.body.grade) filter.grade = req.body.grade;
    const ids = await User.find(filter).distinct("_id");
    if (!ids.length) return res.status(400).json({ success: false, message: "Không có học sinh nào trong nhóm này" });
    await Notification.insertMany(ids.map((user) => ({ user, type: "broadcast", icon, title, body, link })));
    const b = await Broadcast.create({ title, body, icon, link, grade: req.body.grade || undefined, recipients: ids.length, sentBy: req.user._id });
    res.status(201).json({ success: true, data: b });
  } catch (err) {
    next(err);
  }
}

// ---------- Đấu trường ----------
const STATUS_LABEL = {
  waiting: "Người thách đang chơi",
  open: "Chờ bạn nhận lời",
  accepted: "Đang đấu",
  done: "Đã có kết quả",
  declined: "Bị từ chối",
  expired: "Hết hạn",
  cancelled: "Đã huỷ",
};

async function arenaOverview(req, res, next) {
  try {
    const arena = require("./arenaController");
    const cfg = await getArenaConfig();
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const wk = arena.weekStartKey();
    const { start, end } = arena.weekRange(wk);

    const [byStatus, runs7, players7, recent, grades, settlements] = await Promise.all([
      ArenaChallenge.aggregate([{ $match: { live: { $ne: true } } }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
      ArenaRun.countDocuments({ createdAt: { $gte: since }, status: { $ne: "playing" } }),
      ArenaRun.distinct("student", { createdAt: { $gte: since }, status: { $ne: "playing" } }),
      ArenaChallenge.find({ status: { $ne: "waiting" } })
        .sort({ updatedAt: -1 })
        .limit(20)
        .populate("creator opponent winner", "fullName")
        .populate("subject", "name")
        .populate("grade", "name")
        .lean(),
      Grade.find().sort({ order: 1 }).select("name").lean(),
      ArenaSettlement.find()
        .sort({ weekKey: -1, createdAt: -1 })
        .limit(30)
        .populate("grade", "name order")
        .populate("winners.student", "fullName")
        .populate("winners.subject", "name")
        .lean(),
    ]);

    // Bảng xếp hạng tạm thời tuần này của từng lớp × môn (đúng cách tính sẽ dùng khi chốt giải).
    const subjects = await Subject.find().select("name").lean();
    const live = [];
    for (const g of grades) {
      const subs = await ArenaRun.distinct("subject", { grade: g._id, createdAt: { $gte: start, $lt: end }, status: { $ne: "playing" } });
      for (const sub of subs) {
        const { top } = await arena.boardFor({ grade: g._id, subject: sub, from: start, to: end, limit: 1000 });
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

    res.json({
      success: true,
      data: {
        config: cfg,
        week: { weekKey: wk, label: arena.weekLabel(wk), startsAt: start, endsAt: end },
        challenges: Object.fromEntries(byStatus.map((x) => [x._id, x.n])),
        runs7,
        players7: players7.length,
        standings: live,
        history: settlements.map((d) => ({
          _id: d._id,
          weekKey: d.weekKey,
          label: arena.weekLabel(d.weekKey),
          grade: d.grade?.name || "(chưa rõ lớp)",
          skipped: !!d.skipped,
          settledAt: d.createdAt,
          winners: d.winners.map((w) => ({ rank: w.rank, reward: w.reward, name: w.student?.fullName || "?", subject: w.subject?.name || "?", score: w.score, totalQuestions: w.totalQuestions })),
        })),
        recent: recent.map((c) => ({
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
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------- Câu hỏi đấu trường ----------
const DIFF_LABEL = { easy: "Dễ", medium: "Trung bình", hard: "Khó" };

// GET /admin/arena/pool?grade=&subject= — các chủ đề/bài của lớp + môn, số câu dùng được cho đấu trường.
async function arenaPoolOverview(req, res, next) {
  try {
    const arena = require("./arenaController");
    const { grade, subject } = req.query;
    if (!grade || !subject) return res.status(400).json({ success: false, message: "Thiếu lớp hoặc môn" });
    const cfg = await getArenaConfig();
    const types = cfg.includeListening ? arena.CHOICE_TYPES : arena.CHOICE_TYPES.filter((t) => t !== "listen_choice");
    const [chapters, lessons] = await Promise.all([
      Chapter.find({ grade, subject }).sort({ semester: 1, order: 1 }).select("title order semester").lean(),
      Lesson.find({ grade, subject }).sort({ order: 1 }).select("title chapter order isPublished arenaEnabled").lean(),
    ]);
    const ids = lessons.map((l) => l._id);
    const counts = await Question.aggregate([
      { $match: { lesson: { $in: ids } } },
      {
        $group: {
          _id: "$lesson",
          total: { $sum: 1 },
          usable: { $sum: { $cond: [{ $and: [{ $in: ["$type", types] }, { $ne: ["$arenaExcluded", true] }] }, 1, 0] } },
          excluded: { $sum: { $cond: [{ $eq: ["$arenaExcluded", true] }, 1, 0] } },
          easy: { $sum: { $cond: [{ $and: [{ $in: ["$type", types] }, { $ne: ["$arenaExcluded", true] }, { $eq: ["$difficulty", "easy"] }] }, 1, 0] } },
          medium: { $sum: { $cond: [{ $and: [{ $in: ["$type", types] }, { $ne: ["$arenaExcluded", true] }, { $eq: ["$difficulty", "medium"] }] }, 1, 0] } },
          hard: { $sum: { $cond: [{ $and: [{ $in: ["$type", types] }, { $ne: ["$arenaExcluded", true] }, { $eq: ["$difficulty", "hard"] }] }, 1, 0] } },
        },
      },
    ]);
    const C = new Map(counts.map((c) => [String(c._id), c]));
    const pool = await arena.arenaPool(grade, subject, cfg);
    const by = { easy: 0, medium: 0, hard: 0 };
    pool.forEach((q) => (by[q.difficulty] = (by[q.difficulty] || 0) + 1));
    const lessonRow = (l) => {
      const c = C.get(String(l._id)) || {};
      return { _id: l._id, title: l.title, isPublished: l.isPublished !== false, arenaEnabled: l.arenaEnabled !== false, total: c.total || 0, usable: c.usable || 0, excluded: c.excluded || 0, easy: c.easy || 0, medium: c.medium || 0, hard: c.hard || 0 };
    };
    const groups = chapters.map((ch) => ({ _id: ch._id, title: ch.title, semester: ch.semester, lessons: lessons.filter((l) => String(l.chapter) === String(ch._id)).map(lessonRow) }));
    const loose = lessons.filter((l) => !l.chapter || !chapters.some((ch) => String(ch._id) === String(l.chapter)));
    if (loose.length) groups.push({ _id: "none", title: "Bài chưa thuộc chủ đề", lessons: loose.map(lessonRow) });
    res.json({
      success: true,
      data: {
        groups,
        pool: { total: pool.length, ...by },
        mix: { easy: cfg.mixEasy, medium: cfg.mixMedium, hard: cfg.mixHard },
        includeListening: cfg.includeListening,
        enough: pool.length >= 10,
      },
    });
  } catch (err) {
    next(err);
  }
}

// GET /admin/arena/pool/questions?lesson= — câu hỏi của một bài, kèm trạng thái dùng cho đấu trường.
async function arenaPoolQuestions(req, res, next) {
  try {
    const arena = require("./arenaController");
    const cfg = await getArenaConfig();
    const types = cfg.includeListening ? arena.CHOICE_TYPES : arena.CHOICE_TYPES.filter((t) => t !== "listen_choice");
    const qs = await Question.find({ lesson: req.query.lesson }).sort({ order: 1, createdAt: 1 }).lean();
    res.json({
      success: true,
      data: qs.map((q) => ({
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
      })),
    });
  } catch (err) {
    next(err);
  }
}

// PUT /admin/arena/pool/lessons { ids: [], enabled: bool } — bật/tắt nhiều bài cùng lúc.
async function setArenaLessons(req, res, next) {
  try {
    const ids = Array.isArray(req.body.ids) ? req.body.ids : [];
    if (!ids.length) return res.status(400).json({ success: false, message: "Chưa chọn bài nào" });
    const r = await Lesson.updateMany({ _id: { $in: ids } }, { $set: { arenaEnabled: !!req.body.enabled } });
    res.json({ success: true, data: { modified: r.modifiedCount } });
  } catch (err) {
    next(err);
  }
}

// PUT /admin/arena/pool/questions/:id { excluded: bool } — loại / dùng lại một câu.
async function setArenaQuestion(req, res, next) {
  try {
    const q = await Question.findByIdAndUpdate(req.params.id, { $set: { arenaExcluded: !!req.body.excluded } }, { returnDocument: "after" }).select("arenaExcluded");
    if (!q) return res.status(404).json({ success: false, message: "Không tìm thấy câu hỏi" });
    res.json({ success: true, data: q });
  } catch (err) {
    next(err);
  }
}

// GET /admin/arena/pool/sample?grade=&subject= — bốc thử một đề đúng như khi học sinh vào thi.
async function arenaSample(req, res, next) {
  try {
    const arena = require("./arenaController");
    const qs = await arena.pickQuestions(req.query.grade, req.query.subject);
    if (!qs) return res.status(400).json({ success: false, message: "Chưa đủ 10 câu dùng được để tạo đề" });
    const lessons = new Map((await Lesson.find({ _id: { $in: qs.map((q) => q.lesson) } }).select("title").lean()).map((l) => [String(l._id), l.title]));
    res.json({
      success: true,
      data: qs.map((q) => ({ _id: q._id, text: q.text, imageUrl: q.imageUrl, choices: q.choices, correctIndex: q.correctIndex, difficultyLabel: DIFF_LABEL[q.difficulty] || "Dễ", lesson: lessons.get(String(q.lesson)) || "", lessonId: q.lesson })),
    });
  } catch (err) {
    next(err);
  }
}

// PUT /admin/arena/config — chỉnh thời hạn thách đấu, giải tuần…
async function updateArenaConfig(req, res, next) {
  try {
    const { value, error } = sanitizeArenaConfig(req.body);
    if (error) return res.status(400).json({ success: false, message: error });
    const doc = await ArenaConfig.findOneAndUpdate({ key: "main" }, { $set: { ...value, updatedBy: req.user._id } }, { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }).lean();
    clearArenaConfigCache();
    res.json({ success: true, data: doc, message: "Đã lưu cấu hình Đấu trường" });
  } catch (err) {
    next(err);
  }
}

// POST /admin/arena/settle — chốt ngay giải tuần trước cho mọi lớp chưa chốt (bình thường hệ thống tự chốt).
async function settleArenaNow(req, res, next) {
  try {
    const arena = require("./arenaController");
    await arena.sweepChallenges({ force: true });
    await arena.settleAllGrades();
    res.json({ success: true, data: null, message: "Đã chốt giải tuần trước cho tất cả các lớp" });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  catalog,
  listComments,
  bulkDeleteComments,
  listRedemptions,
  updateRedemption,
  listBroadcasts,
  sendBroadcast,
  arenaOverview,
  updateArenaConfig,
  settleArenaNow,
  arenaPoolOverview,
  arenaPoolQuestions,
  setArenaLessons,
  setArenaQuestion,
  arenaSample,
};
