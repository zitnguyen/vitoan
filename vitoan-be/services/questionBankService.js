// ============================================================================
// NGÂN HÀNG CÂU HỎI (QUẢN TRỊ): lọc + phân trang, cây danh mục, sửa hàng loạt,
// AI soạn câu, thêm/sửa/xoá, nhập/xuất Excel.
// ============================================================================
const mongoose = require("mongoose");
const Question = require("../models/Question");
const Lesson = require("../models/Lesson");
const Chapter = require("../models/Chapter");
const Subject = require("../models/Subject");
const Test = require("../models/Test");
const PracticeSet = require("../models/PracticeSet");
const User = require("../models/User");
const Attempt = require("../models/Attempt");
const TestAttempt = require("../models/TestAttempt");
const { escapeRegExp } = require("../utils/regex");
const { badRequest, notFound } = require("../utils/httpError");
const { chatCompletion, parseJsonLoose } = require("./ai/gemini");
const { isObjectId, same, diffFields } = require("../utils/excelSync");

const DIFFICULTIES = ["easy", "medium", "hard"];
const DIFFICULTY_LABEL = { easy: "Dễ", medium: "Trung bình", hard: "Khó" };
const SOURCE_FIELDS = ["kind", "book", "volume", "page", "exercise", "url", "note"];
const PAGE_SIZE_DEFAULT = 25;
const PAGE_SIZE_MAX = 100;
const BULK_MAX = 500;
const EXPORT_MAX = 20000;
const IMPORT_MAX = 5000;
const WRONG_SORT_MIN_ANSWERS = 3; // sắp theo "hay sai" chỉ xét câu có ít nhất 3 lượt trả lời

// Số lượt trả lời / trả lời sai của từng câu (luyện tập + kiểm tra), bỏ tài khoản test.
async function answerStats(ids) {
  const testStudents = await User.find({ isTest: true }).distinct("_id");
  const pipeline = [
    { $match: { student: { $nin: testStudents }, ...(ids ? { "answers.question": { $in: ids } } : {}) } },
    { $unwind: "$answers" },
    ...(ids ? [{ $match: { "answers.question": { $in: ids } } }] : []),
    { $group: { _id: "$answers.question", total: { $sum: 1 }, wrong: { $sum: { $cond: ["$answers.correct", 0, 1] } } } },
  ];
  const [a, b] = await Promise.all([Attempt.aggregate(pipeline), TestAttempt.aggregate(pipeline)]);
  const map = new Map();
  for (const r of [...a, ...b]) {
    const cur = map.get(String(r._id)) || { total: 0, wrong: 0 };
    cur.total += r.total;
    cur.wrong += r.wrong;
    map.set(String(r._id), cur);
  }
  return map;
}

// Bộ lọc câu hỏi dùng chung cho danh sách và xuất Excel.
async function buildFilter(query) {
  const filter = {};
  if (query.search) filter.text = new RegExp(escapeRegExp(query.search.trim()), "i");
  if (query.difficulty) filter.difficulty = query.difficulty;
  if (query.type) filter.type = query.type;
  if (query.source === "self") filter["source.kind"] = { $in: ["self", null] };
  else if (["sgk", "sbt", "other"].includes(query.source)) filter["source.kind"] = query.source;

  if (query.testOnly === "1") {
    filter.testOnly = true; // chỉ các câu riêng của đề kiểm tra
  } else if (query.lesson) {
    filter.lesson = query.lesson;
  } else if (query.subject || query.grade || query.chapter) {
    const lessonFilter = {};
    for (const k of ["subject", "grade", "chapter"]) if (query[k]) lessonFilter[k] = query[k];
    filter.lesson = { $in: await Lesson.find(lessonFilter).distinct("_id") };
  }
  return filter;
}

// Danh sách có phân trang; sort=wrong thì sắp câu hay sai lên đầu.
async function listQuestions(query) {
  const filter = await buildFilter(query);
  let orderedIds = null;
  if (query.sort === "wrong") {
    const stats = await answerStats(null);
    const allowed = new Set((await Question.find(filter).distinct("_id")).map(String));
    orderedIds = [...stats.entries()]
      .filter(([id, st]) => allowed.has(id) && st.total >= WRONG_SORT_MIN_ANSWERS && st.wrong > 0)
      .sort((x, y) => y[1].wrong / y[1].total - x[1].wrong / x[1].total || y[1].total - x[1].total)
      .map(([id]) => id);
  }

  const limit = Math.min(Math.max(Number(query.limit) || PAGE_SIZE_DEFAULT, 1), PAGE_SIZE_MAX);
  const total = orderedIds ? orderedIds.length : await Question.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Math.max(Number(query.page) || 1, 1), pages);
  const pageFilter = orderedIds ? { _id: { $in: orderedIds.slice((page - 1) * limit, page * limit) } } : filter;
  const questions = await Question.find(pageFilter)
    .populate({ path: "lesson", select: "title subject grade chapter", populate: [{ path: "subject", select: "name" }, { path: "grade", select: "name" }, { path: "chapter", select: "title" }] })
    .sort({ createdAt: -1 })
    .skip(orderedIds ? 0 : (page - 1) * limit)
    .limit(limit);

  const pageIds = questions.map((q) => q._id);
  const stats = await answerStats(pageIds);
  const usage = await Test.aggregate([{ $unwind: "$questions" }, { $match: { questions: { $in: pageIds } } }, { $group: { _id: "$questions", n: { $sum: 1 } } }]);
  const usedBy = new Map(usage.map((u) => [String(u._id), u.n]));
  let data = questions.map((q) => ({ ...q.toObject(), stats: stats.get(String(q._id)) || { total: 0, wrong: 0 }, usedInTests: usedBy.get(String(q._id)) || 0 }));
  if (orderedIds) {
    const rank = new Map(orderedIds.map((id, i) => [id, i]));
    data = data.sort((x, y) => rank.get(String(x._id)) - rank.get(String(y._id)));
  }
  return { data, total, page, pages };
}

// Cây Môn → Chủ đề → Bài kèm số câu hỏi.
async function questionTree(grade) {
  const [counts, chapters, lessons, subjects, customCount] = await Promise.all([
    Question.aggregate([{ $group: { _id: "$lesson", n: { $sum: 1 } } }]),
    Chapter.find(grade ? { grade } : {}).sort({ semester: 1, order: 1 }).lean(),
    Lesson.find(grade ? { grade } : {}).select("title chapter subject order").sort({ order: 1 }).lean(),
    Subject.find({}).sort({ name: 1 }).lean(),
    Question.countDocuments({ testOnly: true }),
  ]);
  const countBy = new Map(counts.map((c) => [String(c._id), c.n]));
  const lessonsByChapter = new Map();
  for (const l of lessons) {
    const key = String(l.chapter || "none");
    lessonsByChapter.set(key, [...(lessonsByChapter.get(key) || []), { _id: l._id, title: l.title, total: countBy.get(String(l._id)) || 0 }]);
  }
  const data = subjects
    .map((s) => {
      const chs = chapters
        .filter((c) => String(c.subject) === String(s._id))
        .map((c) => {
          const ls = lessonsByChapter.get(String(c._id)) || [];
          return { _id: c._id, title: c.title, semester: c.semester || 1, total: ls.reduce((a, l) => a + l.total, 0), lessons: ls };
        });
      return { _id: s._id, name: s.name, total: chs.reduce((a, c) => a + c.total, 0), chapters: chs };
    })
    .filter((s) => s.chapters.length > 0);
  return { data, customCount };
}

// Câu đang nằm trong đề kiểm tra hoặc đã có bài kiểm tra trả lời → giữ lại để không hỏng đề và lịch sử điểm.
async function questionsInUse(ids) {
  const objectIds = ids.map((i) => new mongoose.Types.ObjectId(String(i)));
  const [inTests, inAttempts] = await Promise.all([
    Test.distinct("questions", { questions: { $in: objectIds } }),
    TestAttempt.distinct("answers.question", { "answers.question": { $in: objectIds } }),
  ]);
  const asked = new Set(objectIds.map(String));
  return new Set([...inTests, ...inAttempts].map(String).filter((id) => asked.has(id)));
}

// Sửa hàng loạt: đổi mức độ hoặc xoá (câu đang được dùng thì không xoá).
async function bulkUpdate({ ids, action, value }) {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > BULK_MAX) throw badRequest("Chọn từ 1 đến 500 câu hỏi");
  if (action === "difficulty") {
    if (!DIFFICULTIES.includes(value)) throw badRequest("Mức độ không hợp lệ");
    const r = await Question.updateMany({ _id: { $in: ids } }, { $set: { difficulty: value } });
    return { updated: r.modifiedCount };
  }
  if (action === "delete") {
    const blocked = await questionsInUse(ids);
    const free = ids.filter((i) => !blocked.has(String(i)));
    const r = await Question.deleteMany({ _id: { $in: free } });
    await PracticeSet.updateMany({ questions: { $in: free } }, { $pull: { questions: { $in: free } } });
    return { deleted: r.deletedCount, skippedInUse: blocked.size };
  }
  throw badRequest("Thao tác không hợp lệ");
}

// AI soạn câu hỏi trắc nghiệm cho một bài (admin duyệt rồi mới lưu).
async function aiGenerate({ lessonId, count, difficulty, similarTo }) {
  const lesson = await Lesson.findById(lessonId).populate("subject", "name").populate("grade", "name").populate("chapter", "title");
  if (!lesson) throw notFound("Không tìm thấy bài học");
  const n = Math.min(Math.max(Number(count) || 5, 1), 10);
  const level = DIFFICULTIES.includes(difficulty) ? difficulty : "easy";
  const sample = similarTo ? await Question.findById(similarTo) : null;
  const sampleNote = sample
    ? `\nHãy soạn các câu TƯƠNG TỰ câu mẫu sau (cùng dạng bài, cùng kỹ năng, nhưng đổi số liệu/ngữ cảnh, không chép lại câu mẫu): "${sample.text}"${
        sample.choices?.length ? ` — các đáp án mẫu: ${sample.choices.join(" | ")}` : ""
      }.`
    : "";
  const prompt = `Soạn ${n} câu hỏi trắc nghiệm 4 đáp án, mức độ "${DIFFICULTY_LABEL[level]}", cho học sinh ${lesson.grade?.name || ""} môn ${lesson.subject?.name || ""}, bài học "${lesson.title}"${
    lesson.chapter?.title ? ` (chủ đề "${lesson.chapter.title}")` : ""
  }. Mỗi câu chỉ có DUY NHẤT 1 đáp án đúng.${sampleNote}
Chỉ trả về ĐÚNG JSON là một mảng, không thêm chữ nào khác, theo đúng cấu trúc:
[{"text": "nội dung câu hỏi", "choices": ["đáp án 1", "đáp án 2", "đáp án 3", "đáp án 4"], "correctIndex": 0, "explanation": "giải thích ngắn gọn"}]`;
  const drafts = parseJsonLoose(await chatCompletion([{ role: "user", content: prompt }], { maxTokens: 1800, temperature: 0.7 }));
  return drafts.map((q) => ({
    type: "multiple_choice",
    text: q.text || "",
    choices: [...(Array.isArray(q.choices) ? q.choices : []).slice(0, 4), "", "", "", ""].slice(0, 4), // luôn đủ 4 ô
    correctIndex: Number.isInteger(q.correctIndex) ? q.correctIndex : 0,
    explanation: q.explanation || "",
    difficulty: level,
  }));
}

// ----- Thêm / sửa / xoá -----
const createQuestion = (body) => Question.create(body);

async function updateQuestion(id, body) {
  // Validator khi cập nhật không biết `type` của câu → tự kiểm tra số đáp án.
  if (body.choices !== undefined || body.type !== undefined) {
    const existing = await Question.findById(id).select("type choices");
    if (!existing) throw notFound("Không tìm thấy câu hỏi");
    const problem = Question.choicesProblem(body.type || existing.type, body.choices ?? existing.choices);
    if (problem) throw badRequest(problem);
  }
  const question = await Question.findByIdAndUpdate(id, body, { returnDocument: "after", runValidators: true });
  if (!question) throw notFound("Không tìm thấy câu hỏi");
  return question;
}

const removeQuestion = async (id) => {
  if (!isObjectId(id)) throw notFound("Không tìm thấy câu hỏi");
  if ((await questionsInUse([id])).size)
    throw badRequest("Câu hỏi đang được dùng trong đề kiểm tra hoặc bài làm của học sinh nên không xoá được.");
  await Question.findByIdAndDelete(id);
  await PracticeSet.updateMany({ questions: id }, { $pull: { questions: id } });
  return null;
};

// ----- Excel -----
async function exportQuestions(query) {
  const filter = await buildFilter(query);
  if (filter.lesson === undefined && !filter.testOnly) filter.lesson = { $ne: null };
  const questions = await Question.find({ ...filter, testOnly: { $ne: true } })
    .populate({ path: "lesson", select: "title subject grade chapter order", populate: [{ path: "subject", select: "name" }, { path: "grade", select: "name" }, { path: "chapter", select: "title order semester" }] })
    .sort({ lesson: 1, order: 1, createdAt: 1 })
    .limit(EXPORT_MAX)
    .lean();
  return questions.filter((q) => q.lesson);
}

const validationMessage = (err) => Object.values(err.errors).map((e) => e.message).join("; ");

// Nhập từ Excel: dòng có mã thì cập nhật (chỉ khi có thay đổi), không có mã thì thêm mới.
async function importQuestions(rawItems) {
  const items = Array.isArray(rawItems) ? rawItems.slice(0, IMPORT_MAX) : [];
  if (!items.length) throw badRequest("Không có câu hỏi nào để nhập");
  const lessonIds = [...new Set(items.map((q) => String(q.lesson || "")))].filter(isObjectId);
  const found = new Set((await Lesson.find({ _id: { $in: lessonIds } }).select("_id")).map((l) => String(l._id)));

  // Thứ tự câu mới: nối tiếp câu cuối của bài
  const maxOrder = {};
  const nextOrder = async (lessonId) => {
    if (maxOrder[lessonId] === undefined) maxOrder[lessonId] = (await Question.findOne({ lesson: lessonId }).sort({ order: -1 }).select("order"))?.order || 0;
    return ++maxOrder[lessonId];
  };

  const errors = [];
  const docs = [];
  let updated = 0;
  let unchanged = 0;
  for (let i = 0; i < items.length; i++) {
    const raw = items[i];
    const row = raw.row || i + 2;
    if (raw._id) {
      const existing = isObjectId(String(raw._id)) ? await Question.findById(raw._id) : null;
      if (!existing) { errors.push({ row, message: `Không tìm thấy câu hỏi có mã ${raw._id}` }); continue; }
      if (raw.lesson && !found.has(String(raw.lesson))) { errors.push({ row, message: "Không tìm thấy bài học" }); continue; }
      const isFill = raw.type === "fill_blank" || raw.type === "listen_fill";
      const next = {
        lesson: raw.lesson || undefined,
        type: raw.type,
        text: raw.text,
        audioText: raw.audioText ?? "",
        explanation: raw.explanation ?? "",
        difficulty: raw.difficulty,
        imageUrl: raw.imageUrl ? raw.imageUrl : undefined, // ô trống = giữ ảnh cũ
        choices: isFill ? [] : raw.choices,
        correctIndex: isFill ? 0 : raw.correctIndex,
        correctText: isFill ? raw.correctText : "",
      };
      const changed = diffFields(existing, next);
      const src = { ...(existing.source?.toObject?.() || {}), ...(raw.source || {}) };
      if (SOURCE_FIELDS.some((f) => !same(existing.source?.[f], src[f]))) changed.source = Object.fromEntries(SOURCE_FIELDS.map((f) => [f, src[f] ?? ""]));
      if (!Object.keys(changed).length) { unchanged++; continue; }
      const err = new Question({ ...existing.toObject(), ...changed }).validateSync();
      if (err) { errors.push({ row, message: validationMessage(err) }); continue; }
      await Question.updateOne({ _id: existing._id }, { $set: changed });
      updated++;
      continue;
    }
    if (!found.has(String(raw.lesson))) { errors.push({ row, message: "Không tìm thấy bài học" }); continue; }
    const doc = new Question({ ...raw, row: undefined, _id: undefined, order: await nextOrder(String(raw.lesson)) });
    const err = doc.validateSync();
    if (err) { errors.push({ row, message: validationMessage(err) }); continue; }
    docs.push(doc);
  }
  if (docs.length) await Question.insertMany(docs);
  return { inserted: docs.length, updated, unchanged, errors };
}

module.exports = { answerStats, buildFilter, listQuestions, questionTree, bulkUpdate, aiGenerate, createQuestion, updateQuestion, removeQuestion, exportQuestions, importQuestions };
