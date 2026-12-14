// ============================================================================
// CÂU HỎI PHÍA HỌC SINH: lấy câu của bài (đã giấu đáp án), kiểm tra một câu.
// ============================================================================
const Question = require("../models/Question");
const Lesson = require("../models/Lesson");
const { dedupeQuestions } = require("../utils/dedupe");
const { gradeAnswer } = require("../utils/grading");
const { isStaff } = require("../utils/rbac");
const { HttpError, notFound } = require("../utils/httpError");
const { assertStudentGrade, assertLessonVisible } = require("../utils/gradeAccess");

// Câu hỏi gửi cho học sinh: bỏ đáp án (correctIndex, correctText) và giải thích → mở F12 không thấy đáp án.
function stripQuestion(question) {
  const { _id, type, text, audioText, imageUrl, choices, choiceImages, difficulty, order, source } = question;
  return { _id, type, text, audioText, imageUrl, choices, choiceImages, difficulty, order, source };
}
// Như trên nhưng giữ cả mã bài học (dùng cho danh sách câu của một bài).
const stripAnswer = (question) => {
  const { _id, ...rest } = stripQuestion(question);
  return { _id, lesson: question.lesson, ...rest };
};

const needLogin = () => new HttpError(401, "Vui lòng đăng nhập để làm bài học này");

// Câu hỏi của một bài: khách chỉ làm được bài thử, học sinh chỉ bài đúng lớp.
async function listByLesson(user, lessonId) {
  const lesson = await Lesson.findById(lessonId).select("isTrial grade isPublished");
  if (!lesson) throw notFound("Không tìm thấy bài học");
  if (!user && !lesson.isTrial) throw needLogin();
  await assertStudentGrade(user, lesson.grade);
  assertLessonVisible(user, lesson);
  const questions = await Question.find({ lesson: lessonId }).sort({ order: 1, createdAt: 1 });
  return isStaff(user) ? questions : dedupeQuestions(questions).map(stripAnswer);
}

// Bấm "Kiểm tra" một câu: lấy câu gốc có đáp án, chấm, rồi mới trả đáp án + giải thích.
async function checkAnswer(user, questionId, answer) {
  const question = await Question.findById(questionId);
  if (!question) throw notFound("Không tìm thấy câu hỏi");
  const lesson = await Lesson.findById(question.lesson).select("isTrial grade isPublished");
  if (!user && !lesson?.isTrial) throw needLogin();
  await assertStudentGrade(user, lesson?.grade);
  assertLessonVisible(user, lesson);
  return {
    correct: gradeAnswer(question, answer),
    correctIndex: question.correctIndex,
    correctIndexes: question.correctIndexes,
    correctText: question.correctText,
    explanation: question.explanation,
  };
}

module.exports = { stripQuestion, stripAnswer, listByLesson, checkAnswer };
