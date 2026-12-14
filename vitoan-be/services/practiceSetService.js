// ============================================================================
// BỘ LUYỆN TẬP (nhiều đề luyện cho một bài): danh sách, làm bài, quản trị, nhập/xuất Excel.
// ============================================================================
const PracticeSet = require("../models/PracticeSet");
const Lesson = require("../models/Lesson");
const Attempt = require("../models/Attempt");
const Question = require("../models/Question");
const { escapeRegExp } = require("../utils/regex");
const { dedupeQuestions } = require("../utils/dedupe");
const { isStaff } = require("../utils/rbac");
const { HttpError, badRequest, notFound } = require("../utils/httpError");
const { isObjectId, diffFields, toBool } = require("../utils/excelSync");
const { stripQuestion } = require("./questionService");
const { assertStudentGrade, assertLessonVisible } = require("../utils/gradeAccess");

const LIST_LIMIT = 200;
const IMPORT_MAX = 5000;
const LEVELS = ["easy", "medium", "hard"];

const summary = (set) => ({
  _id: set._id,
  lesson: set.lesson,
  title: set.title,
  level: set.level,
  order: set.order,
  questionCount: set.questions.length,
  timeLimitSeconds: set.timeLimitSeconds,
});

// Quản trị: danh sách có lọc.
async function listSets(query) {
  const filter = {};
  if (query.search) filter.title = new RegExp(escapeRegExp(query.search.trim()), "i");
  if (query.level) filter.level = query.level;
  if (query.status === "draft") filter.isPublished = false;
  else if (query.status === "published") filter.isPublished = true;
  if (query.subject || query.grade || query.chapter) {
    const lessonFilter = {};
    for (const k of ["subject", "grade", "chapter"]) if (query[k]) lessonFilter[k] = query[k];
    filter.lesson = { $in: await Lesson.find(lessonFilter).distinct("_id") };
  }
  const sets = await PracticeSet.find(filter)
    .populate({ path: "lesson", select: "title subject grade chapter", populate: [{ path: "subject", select: "name" }, { path: "grade", select: "name" }, { path: "chapter", select: "title" }] })
    .sort({ createdAt: -1 })
    .limit(LIST_LIMIT);
  return sets.map((set) => ({ ...summary(set), isPublished: set.isPublished }));
}

// Các bộ luyện tập của một bài (kèm lượt làm gần nhất của người xem).
async function listByLesson(user, lessonId) {
  const lesson = await Lesson.findById(lessonId).select("isTrial grade isPublished");
  if (!lesson) throw notFound("Không tìm thấy bài học");
  if (!user && !lesson.isTrial) throw new HttpError(401, "Vui lòng đăng nhập để xem bài luyện tập");
  await assertStudentGrade(user, lesson.grade);
  assertLessonVisible(user, lesson);
  const filter = { lesson: lessonId };
  if (!isStaff(user)) filter.isPublished = true;
  const sets = await PracticeSet.find(filter).sort({ order: 1, createdAt: 1 });

  const lastAttemptBySet = new Map();
  if (user) {
    const attempts = await Attempt.find({ student: user._id, practiceSet: { $in: sets.map((s) => s._id) } }).sort({ createdAt: -1 });
    for (const a of attempts) if (!lastAttemptBySet.has(String(a.practiceSet))) lastAttemptBySet.set(String(a.practiceSet), a);
  }
  return sets.map((set) => {
    const last = lastAttemptBySet.get(String(set._id));
    return { ...summary(set), lastAttempt: last ? { score: last.score, totalQuestions: last.totalQuestions, createdAt: last.createdAt } : null };
  });
}

// Mở một bộ để làm: học sinh nhận câu đã giấu đáp án.
async function getSet(user, setId) {
  const set = await PracticeSet.findById(setId).populate("questions");
  // Bộ nháp: chỉ nhân sự quản trị xem được, người khác coi như không tồn tại.
  if (!set || (!set.isPublished && !isStaff(user))) throw notFound("Không tìm thấy bài luyện tập");
  const lesson = await Lesson.findById(set.lesson).select("isTrial title chapter subject grade isPublished").populate("subject", "name slug").populate("grade", "name slug");
  if (!user && !lesson?.isTrial) throw new HttpError(401, "Vui lòng đăng nhập để làm bài luyện tập này");
  await assertStudentGrade(user, lesson?.grade?._id);
  assertLessonVisible(user, lesson);
  return {
    _id: set._id,
    lesson: set.lesson,
    lessonInfo: lesson ? { _id: lesson._id, title: lesson.title, chapter: lesson.chapter, subject: lesson.subject, grade: lesson.grade } : null,
    title: set.title,
    level: set.level,
    timeLimitSeconds: set.timeLimitSeconds,
    isPublished: set.isPublished,
    questions: isStaff(user) ? set.questions : dedupeQuestions(set.questions).map(stripQuestion),
  };
}

// ----- Quản trị -----
const createSet = (body) => PracticeSet.create(body);

async function updateSet(id, body) {
  const set = await PracticeSet.findByIdAndUpdate(id, body, { returnDocument: "after", runValidators: true });
  if (!set) throw notFound("Không tìm thấy bài luyện tập");
  return set;
}

const removeSet = async (id) => {
  await PracticeSet.findByIdAndDelete(id);
  return null;
};

// Xuất Excel: mỗi dòng một câu của một bộ.
async function exportSets(lesson) {
  if (!isObjectId(String(lesson))) throw badRequest("Thiếu bài học");
  const sets = await PracticeSet.find({ lesson }).sort({ order: 1, createdAt: 1 }).populate("questions", "text type").lean();
  const rows = [];
  for (const s of sets) {
    const base = { setId: s._id, title: s.title, level: s.level, timeLimitSeconds: s.timeLimitSeconds || 0, isPublished: s.isPublished, order: s.order };
    if (!s.questions.length) rows.push({ ...base, questionId: "", questionText: "" });
    for (const q of s.questions) rows.push({ ...base, questionId: q._id, questionText: q.text });
  }
  return rows;
}

// Nhập Excel: gom các dòng cùng bộ (theo mã hoặc theo tên), kiểm tra câu thuộc bài, rồi tạo/cập nhật bộ.
async function importSets({ lesson, rows }) {
  const items = Array.isArray(rows) ? rows.slice(0, IMPORT_MAX) : [];
  if (!isObjectId(String(lesson)) || !(await Lesson.exists({ _id: lesson }))) throw badRequest("Không tìm thấy bài học");
  if (!items.length) throw badRequest("Không có dòng nào để nhập");

  const lessonQuestionIds = new Set((await Question.find({ lesson }).distinct("_id")).map(String));
  const groups = new Map();
  const errors = [];
  items.forEach((raw, i) => {
    const row = raw.row || i + 2;
    const title = String(raw.title || "").trim();
    if (!title) { errors.push({ row, message: "Thiếu tên bộ luyện tập" }); return; }
    const key = raw.setId ? `id:${raw.setId}` : `new:${title.toLowerCase()}`;
    const g = groups.get(key) || { setId: raw.setId || "", title, first: row, rows: [], level: raw.level, timeLimitSeconds: raw.timeLimitSeconds, isPublished: raw.isPublished, order: raw.order };
    g.rows.push({ row, questionId: String(raw.questionId || "").trim() });
    groups.set(key, g);
  });

  let inserted = 0;
  let updated = 0;
  let unchanged = 0;
  let nextOrder = (await PracticeSet.findOne({ lesson }).sort({ order: -1 }).select("order"))?.order || 0;
  for (const g of groups.values()) {
    const bad = g.rows.find((r) => r.questionId && (!isObjectId(r.questionId) || !lessonQuestionIds.has(r.questionId)));
    if (bad) { errors.push({ row: bad.row, message: `Mã câu hỏi "${bad.questionId}" không thuộc bài học này` }); continue; }
    const next = {
      title: g.title,
      level: LEVELS.includes(g.level) ? g.level : undefined,
      timeLimitSeconds: g.timeLimitSeconds === "" || g.timeLimitSeconds === undefined ? undefined : Math.max(0, Number(g.timeLimitSeconds) || 0),
      isPublished: toBool(g.isPublished, undefined),
      order: g.order === "" || g.order === undefined || Number.isNaN(Number(g.order)) ? undefined : Number(g.order),
      questions: [...new Set(g.rows.map((r) => r.questionId).filter(Boolean))],
    };
    if (g.setId) {
      const set = isObjectId(String(g.setId)) ? await PracticeSet.findOne({ _id: g.setId, lesson }) : null;
      if (!set) { errors.push({ row: g.first, message: `Không tìm thấy bộ luyện tập có mã ${g.setId} trong bài này` }); continue; }
      const changed = diffFields(set, next);
      if (!Object.keys(changed).length) { unchanged++; continue; }
      await PracticeSet.updateOne({ _id: set._id }, { $set: changed });
      updated++;
    } else {
      await PracticeSet.create({ lesson, ...Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)), order: next.order ?? ++nextOrder });
      inserted++;
    }
  }
  return { inserted, updated, unchanged, errors };
}

module.exports = { listSets, listByLesson, getSet, createSet, updateSet, removeSet, exportSets, importSets };
