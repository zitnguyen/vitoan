// ============================================================================
// BÀI HỌC: danh sách, mở bài, thích bài, quản trị, nhập/xuất Excel.
// ============================================================================
const Lesson = require("../models/Lesson");
const Question = require("../models/Question");
const PracticeSet = require("../models/PracticeSet");
const ReviewContent = require("../models/ReviewContent");
const Chapter = require("../models/Chapter");
const { isObjectId, diffFields, toBool } = require("../utils/excelSync");
const { isStaff } = require("../utils/rbac");
const { badRequest, notFound } = require("../utils/httpError");
const { assertStudentGrade, assertLessonVisible } = require("../utils/gradeAccess");

const IMPORT_MAX = 2000;

// Danh sách bài (học sinh chỉ thấy bài đã xuất bản). withCounts=1 thì kèm số câu, số bộ luyện tập, có video/lý thuyết.
async function listLessons(user, query) {
  const filter = {};
  for (const k of ["grade", "subject", "chapter"]) if (query[k]) filter[k] = query[k];
  if (!isStaff(user)) filter.isPublished = true;
  const lessons = await Lesson.find(filter).populate("subject", "name slug").populate("grade", "name slug order").sort({ order: 1, createdAt: 1 });
  if (query.withCounts !== "1") return lessons;

  const ids = lessons.map((l) => l._id);
  const [qCounts, psCounts, reviews] = await Promise.all([
    Question.aggregate([{ $match: { lesson: { $in: ids } } }, { $group: { _id: "$lesson", n: { $sum: 1 } } }]),
    PracticeSet.aggregate([{ $match: { lesson: { $in: ids } } }, { $group: { _id: "$lesson", n: { $sum: 1 } } }]),
    ReviewContent.find({ lesson: { $in: ids } }).select("lesson videoUrl content").lean(),
  ]);
  const qMap = new Map(qCounts.map((c) => [String(c._id), c.n]));
  const psMap = new Map(psCounts.map((c) => [String(c._id), c.n]));
  const rMap = new Map(reviews.map((r) => [String(r.lesson), r]));
  return lessons.map((l) => {
    const r = rMap.get(String(l._id));
    return {
      ...l.toObject(),
      questionCount: qMap.get(String(l._id)) || 0,
      practiceSetCount: psMap.get(String(l._id)) || 0,
      hasVideo: !!r?.videoUrl,
      hasContent: !!r?.content,
    };
  });
}

// Mở một bài: tăng lượt xem (trackView=1), học sinh chỉ mở được bài đúng lớp.
async function getLesson(user, lessonId, { trackView } = {}) {
  const lesson = await Lesson.findById(lessonId).populate("subject", "name slug").populate("grade", "name slug order");
  if (!lesson) throw notFound("Không tìm thấy bài học");
  await assertStudentGrade(user, lesson.grade?._id, `Bài học này thuộc ${lesson.grade?.name || "lớp khác"}, không phải lớp em đã chọn.`);
  assertLessonVisible(user, lesson);
  const data = lesson.toObject();
  // chỉ tính lượt xem khi người xem thật sự được mở bài
  if (trackView === "1") {
    await Lesson.findByIdAndUpdate(lessonId, { $inc: { viewCount: 1 } });
    data.viewCount = (data.viewCount || 0) + 1;
  }
  data.likeCount = lesson.likedBy.length;
  data.likedByMe = !!(user && lesson.likedBy.some((id) => id.toString() === user._id.toString()));
  delete data.likedBy; // không lộ danh sách người thích
  return data;
}

// Bấm thích / bỏ thích.
async function toggleLike(userId, lessonId) {
  const lesson = await Lesson.findById(lessonId);
  if (!lesson) throw notFound("Không tìm thấy bài học");
  const idx = lesson.likedBy.findIndex((id) => id.toString() === userId.toString());
  if (idx >= 0) lesson.likedBy.splice(idx, 1);
  else lesson.likedBy.push(userId);
  await lesson.save();
  return { likeCount: lesson.likedBy.length, likedByMe: idx < 0 };
}

// ----- Quản trị -----
const createLesson = (body) => Lesson.create(body);

async function updateLesson(id, body) {
  const lesson = await Lesson.findByIdAndUpdate(id, body, { returnDocument: "after", runValidators: true });
  if (!lesson) throw notFound("Không tìm thấy bài học");
  return lesson;
}

// Xoá bài kèm toàn bộ câu hỏi của bài.
async function removeLesson(id) {
  await Lesson.findByIdAndDelete(id);
  await Question.deleteMany({ lesson: id });
  return null;
}

// Xuất Excel: mỗi dòng một bài, kèm chủ đề, lý thuyết, video, số câu.
async function exportLessons({ subject, grade }) {
  if (!subject || !grade) throw badRequest("Thiếu môn hoặc lớp");
  const chapters = await Chapter.find({ subject, grade }).sort({ semester: 1, order: 1 }).lean();
  const lessons = await Lesson.find({ subject, grade }).sort({ order: 1, createdAt: 1 }).lean();
  const ids = lessons.map((l) => l._id);
  const [qCounts, reviews] = await Promise.all([
    Question.aggregate([{ $match: { lesson: { $in: ids } } }, { $group: { _id: "$lesson", n: { $sum: 1 } } }]),
    ReviewContent.find({ lesson: { $in: ids } }).lean(),
  ]);
  const qMap = new Map(qCounts.map((c) => [String(c._id), c.n]));
  const rMap = new Map(reviews.map((r) => [String(r.lesson), r]));
  const rows = [];
  for (const c of chapters) {
    for (const l of lessons.filter((x) => String(x.chapter) === String(c._id))) {
      const r = rMap.get(String(l._id));
      rows.push({
        _id: l._id,
        semester: c.semester || 1,
        chapter: c.title,
        title: l.title,
        description: l.description || "",
        order: l.order,
        isPublished: l.isPublished,
        isTrial: !!l.isTrial,
        randomQuestionCount: l.randomQuestionCount || 0,
        content: r?.content || "",
        examples: r?.examples || [],
        videoUrl: r?.videoUrl || "",
        questionCount: qMap.get(String(l._id)) || 0,
      });
    }
  }
  return rows;
}

const optionalNumber = (v) => (v === "" || v === undefined ? undefined : Number(v));
const normalizeText = (s) => String(s ?? "").replace(/\r\n/g, "\n").trim();

// Nhập Excel: dòng có mã thì cập nhật bài + lý thuyết, không có mã thì tạo mới; chủ đề chưa có thì tạo.
async function importLessons({ subject, grade, rows }) {
  const items = Array.isArray(rows) ? rows.slice(0, IMPORT_MAX) : [];
  if (!isObjectId(String(subject)) || !isObjectId(String(grade))) throw badRequest("Thiếu môn hoặc lớp");
  if (!items.length) throw badRequest("Không có bài học nào để nhập");

  const chapterByTitle = new Map((await Chapter.find({ subject, grade }).lean()).map((c) => [c.title.trim().toLowerCase(), c]));
  let chapterOrder = chapterByTitle.size;
  const errors = [];
  let inserted = 0;
  let updated = 0;
  let unchanged = 0;
  let chaptersCreated = 0;

  for (let i = 0; i < items.length; i++) {
    const raw = items[i];
    const row = raw.row || i + 2;
    const title = String(raw.title || "").trim();
    const chapterTitle = String(raw.chapter || "").trim();
    if (!title) { errors.push({ row, message: "Thiếu tên bài học" }); continue; }
    if (!chapterTitle) { errors.push({ row, message: "Thiếu tên chủ đề" }); continue; }

    let chapter = chapterByTitle.get(chapterTitle.toLowerCase());
    if (!chapter) {
      chapter = (await Chapter.create({ title: chapterTitle, subject, grade, order: ++chapterOrder, semester: Number(raw.semester) === 2 ? 2 : 1 })).toObject();
      chapterByTitle.set(chapterTitle.toLowerCase(), chapter);
      chaptersCreated++;
    }

    const next = {
      title,
      description: String(raw.description ?? "").trim(),
      chapter: chapter._id,
      order: optionalNumber(raw.order),
      isPublished: toBool(raw.isPublished, undefined),
      isTrial: toBool(raw.isTrial, undefined),
      randomQuestionCount: raw.randomQuestionCount === "" || raw.randomQuestionCount === undefined ? undefined : Math.max(0, Number(raw.randomQuestionCount) || 0),
    };
    if (next.order !== undefined && Number.isNaN(next.order)) next.order = undefined;
    const review = {
      content: normalizeText(raw.content),
      examples: (Array.isArray(raw.examples) ? raw.examples : []).map((s) => String(s).trim()).filter(Boolean),
      videoUrl: String(raw.videoUrl ?? "").trim(),
    };

    if (raw._id) {
      const lesson = isObjectId(String(raw._id)) ? await Lesson.findOne({ _id: raw._id, subject, grade }) : null;
      if (!lesson) { errors.push({ row, message: `Không tìm thấy bài học có mã ${raw._id} trong môn/lớp này` }); continue; }
      const current = { title: lesson.title.trim(), description: (lesson.description || "").trim(), chapter: lesson.chapter, order: lesson.order, isPublished: lesson.isPublished, isTrial: !!lesson.isTrial, randomQuestionCount: lesson.randomQuestionCount || 0 };
      const changed = diffFields(current, next);
      const lessonChanged = Object.keys(changed).length > 0;
      if (lessonChanged) { await Lesson.updateOne({ _id: lesson._id }, { $set: changed }); updated++; }
      const rc = await ReviewContent.findOne({ lesson: lesson._id });
      const hasReview = review.content || review.examples.length || review.videoUrl;
      if (rc) {
        const rcChanged = diffFields({ content: normalizeText(rc.content), examples: (rc.examples || []).map((s) => s.trim()).filter(Boolean), videoUrl: (rc.videoUrl || "").trim() }, review);
        if (Object.keys(rcChanged).length) {
          await ReviewContent.updateOne({ _id: rc._id }, { $set: rcChanged });
          if (!lessonChanged) updated++;
        } else if (!lessonChanged) unchanged++;
      } else if (hasReview) {
        await ReviewContent.create({ lesson: lesson._id, title: `Kiến thức: ${title}`, ...review });
        if (!lessonChanged) updated++;
      } else if (!lessonChanged) unchanged++;
      continue;
    }

    if (await Lesson.exists({ subject, grade, chapter: chapter._id, title })) { errors.push({ row, message: `Bài "${title}" đã có trong chủ đề này (muốn sửa thì giữ nguyên cột Mã)` }); continue; }
    const last = await Lesson.findOne({ chapter: chapter._id }).sort({ order: -1 }).select("order");
    const lesson = await Lesson.create({
      ...Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)),
      subject,
      grade,
      order: next.order ?? (last?.order || 0) + 1,
    });
    if (review.content || review.examples.length || review.videoUrl) await ReviewContent.create({ lesson: lesson._id, title: `Kiến thức: ${title}`, ...review });
    inserted++;
  }
  return { inserted, updated, unchanged, chaptersCreated, errors };
}

module.exports = { listLessons, getLesson, toggleLike, createLesson, updateLesson, removeLesson, exportLessons, importLessons };
