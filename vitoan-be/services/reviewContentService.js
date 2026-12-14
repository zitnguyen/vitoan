// ============================================================================
// LÝ THUYẾT BÀI HỌC ("Kiến thức cần nhớ" + ví dụ + video)
// ============================================================================
const ReviewContent = require("../models/ReviewContent");
const Lesson = require("../models/Lesson");
const { chatCompletion, parseJsonLoose } = require("./ai/gemini");
const { escapeRegExp } = require("../utils/regex");
const { HttpError, notFound } = require("../utils/httpError");
const { assertStudentGrade, assertLessonVisible } = require("../utils/gradeAccess");

// Quản trị: danh sách bài kèm phần lý thuyết (nếu đã có).
async function listByLessons(query) {
  const filter = {};
  for (const k of ["grade", "subject", "chapter"]) if (query[k]) filter[k] = query[k];
  if (query.search) filter.title = new RegExp(escapeRegExp(query.search.trim()), "i");
  const lessons = await Lesson.find(filter).populate("subject", "name slug").populate("grade", "name slug").populate("chapter", "title").sort({ order: 1, createdAt: 1 });
  const reviews = await ReviewContent.find({ lesson: { $in: lessons.map((l) => l._id) } }).select("lesson title updatedAt");
  const reviewByLesson = new Map(reviews.map((r) => [String(r.lesson), r]));
  return lessons.map((lesson) => ({ lesson, review: reviewByLesson.get(String(lesson._id)) || null }));
}

// Lý thuyết của một bài (khách chỉ xem được bài thử).
async function getByLesson(user, lessonId) {
  const lesson = await Lesson.findById(lessonId).select("isTrial grade isPublished");
  if (!lesson) throw notFound("Không tìm thấy bài học");
  if (!user && !lesson.isTrial) throw new HttpError(401, "Vui lòng đăng nhập để xem lý thuyết bài này");
  await assertStudentGrade(user, lesson.grade);
  assertLessonVisible(user, lesson);
  return ReviewContent.findOne({ lesson: lessonId });
}

// AI soạn "kiến thức cần nhớ" cho một bài (admin duyệt rồi mới lưu).
async function aiGenerate(lessonId) {
  const lesson = await Lesson.findById(lessonId).populate("subject", "name").populate("grade", "name").populate("chapter", "title");
  if (!lesson) throw notFound("Không tìm thấy bài học");
  const prompt = `Soạn nội dung "kiến thức cần nhớ" ngắn gọn, dễ hiểu cho học sinh ${lesson.grade?.name || ""} môn ${lesson.subject?.name || ""}, bài học "${lesson.title}"${
    lesson.chapter?.title ? ` (chủ đề "${lesson.chapter.title}")` : ""
  }.
Chỉ trả về ĐÚNG JSON, không thêm chữ nào khác, theo đúng cấu trúc:
{"content": "đoạn văn kiến thức cần nhớ, 3-6 câu, dễ hiểu với trẻ em", "examples": ["ví dụ minh hoạ 1", "ví dụ minh hoạ 2", "ví dụ minh hoạ 3"]}`;
  return parseJsonLoose(await chatCompletion([{ role: "user", content: prompt }], { maxTokens: 600, temperature: 0.6 }));
}

const createReview = (body) => ReviewContent.create(body);

async function updateReview(id, body) {
  const review = await ReviewContent.findByIdAndUpdate(id, body, { returnDocument: "after", runValidators: true });
  if (!review) throw notFound("Không tìm thấy nội dung ôn tập");
  return review;
}

const removeReview = async (id) => {
  await ReviewContent.findByIdAndDelete(id);
  return null;
};

module.exports = { listByLessons, getByLesson, aiGenerate, createReview, updateReview, removeReview };
