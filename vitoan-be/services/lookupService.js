// ============================================================================
// TRA CỨU THEO ID (admin dán một ID bất kỳ → biết đó là gì và nằm ở đâu).
// Thử lần lượt từng loại dữ liệu, gặp loại nào trước thì trả về loại đó.
// ============================================================================
const mongoose = require("mongoose");
const Subject = require("../models/Subject");
const Grade = require("../models/Grade");
const Chapter = require("../models/Chapter");
const Lesson = require("../models/Lesson");
const Question = require("../models/Question");
const PracticeSet = require("../models/PracticeSet");
const Test = require("../models/Test");
const ReviewContent = require("../models/ReviewContent");
const User = require("../models/User");
const { badRequest, notFound } = require("../utils/httpError");

// Đường dẫn Môn → Lớp → Chủ đề → Bài của một bài học.
async function lessonPath(lessonId) {
  const lesson = await Lesson.findById(lessonId).select("title subject grade chapter").populate("subject", "name slug").populate("grade", "name slug").populate("chapter", "title");
  return lesson ? { subject: lesson.subject, grade: lesson.grade, chapter: lesson.chapter, lesson: { _id: lesson._id, title: lesson.title } } : {};
}

async function lookup(raw) {
  const id = (String(raw || "").match(/[a-f0-9]{24}/i) || [])[0]; // nhận cả link dán vào, lấy đoạn ID 24 ký tự
  if (!id || !mongoose.isValidObjectId(id)) throw badRequest("ID không hợp lệ");

  if (await Lesson.findById(id).select("_id")) return { type: "lesson", id, path: await lessonPath(id) };

  const question = await Question.findById(id).select("lesson text");
  if (question) return { type: "question", id, label: question.text, path: await lessonPath(question.lesson) };

  const chapter = await Chapter.findById(id).populate("subject", "name slug").populate("grade", "name slug");
  if (chapter) return { type: "chapter", id, path: { subject: chapter.subject, grade: chapter.grade, chapter: { _id: chapter._id, title: chapter.title } } };

  const set = await PracticeSet.findById(id).select("lesson title");
  if (set) return { type: "practiceSet", id, label: set.title, path: await lessonPath(set.lesson) };

  const review = await ReviewContent.findById(id).select("lesson title");
  if (review) return { type: "reviewContent", id, label: review.title, path: await lessonPath(review.lesson) };

  const test = await Test.findById(id).select("title subject grade chapter").populate("subject", "name slug").populate("grade", "name slug").populate("chapter", "title");
  if (test) return { type: "test", id, label: test.title, path: { subject: test.subject, grade: test.grade, chapter: test.chapter } };

  const subject = await Subject.findById(id);
  if (subject) return { type: "subject", id, label: subject.name, path: { subject } };
  const grade = await Grade.findById(id);
  if (grade) return { type: "grade", id, label: grade.name, path: { grade } };
  const user = await User.findById(id).select("fullName username");
  if (user) return { type: "user", id, label: `${user.fullName} (@${user.username})`, path: {} };

  throw notFound("Không tìm thấy dữ liệu nào với ID này");
}

module.exports = { lookup };
