// ============================================================================
// LUYỆN TẬP: nộp bài, điểm thưởng theo kỷ lục, lưu bài làm dở, xem kết quả.
// ============================================================================
const Question = require("../models/Question");
const Attempt = require("../models/Attempt");
const Lesson = require("../models/Lesson");
const User = require("../models/User");
const PracticeSet = require("../models/PracticeSet");
const PracticeProgress = require("../models/PracticeProgress");
const { gradeAnswer } = require("../utils/grading");
const { isStaff } = require("../utils/rbac");
const { badRequest, forbidden, notFound } = require("../utils/httpError");
const { checkAndAwardBadges } = require("./badgeService");
const { PASS_PERCENT } = require("./learningService");
const { levelRemark, breakdownByLesson } = require("./analysisService");
const { attemptReview } = require("./ai/attemptReview");
const { assertStudentGrade, assertLessonVisible } = require("../utils/gradeAccess");

const POINTS_PER_CORRECT = 10; // mỗi câu vượt kỷ lục được 10 điểm
const PERFECT_BONUS = 20; // lần đầu đạt tuyệt đối thêm 20
const MAX_DURATION_SECONDS = 6 * 3600; // kẹp thời gian làm bài tối đa 6 giờ
const PROGRESS_LIST_LIMIT = 20;


// Kỷ lục cũ của một bài (hoặc bộ luyện tập): điểm cao nhất, đã từng tuyệt đối chưa, số lượt.
async function practiceRecord(studentId, { lesson, practiceSet }, excludeId) {
  const filter = { student: studentId };
  if (excludeId) filter._id = { $ne: excludeId };
  if (practiceSet) filter.practiceSet = practiceSet;
  else {
    filter.lesson = lesson;
    filter.practiceSet = { $exists: false };
  }
  const previous = await Attempt.find(filter).select("score totalQuestions").lean();
  return {
    best: previous.reduce((m, a) => Math.max(m, a.score), 0),
    hadPerfect: previous.some((a) => a.totalQuestions > 0 && a.score === a.totalQuestions),
    attempts: previous.length,
  };
}

// Điểm thưởng = phần VƯỢT kỷ lục cũ × 10, lần đầu tuyệt đối +20 → làm lại không cày được điểm.
async function practicePointsEarned(studentId, attempt) {
  const { best: prevBest, hadPerfect } = await practiceRecord(studentId, attempt, attempt._id);
  let points = Math.max(0, attempt.score - prevBest) * POINTS_PER_CORRECT;
  if (attempt.score === attempt.totalQuestions && attempt.totalQuestions > 0 && !hadPerfect) points += PERFECT_BONUS;
  return { points, previousBest: prevBest, hadPerfect };
}

// Kỷ lục hiện tại (hiện trên màn làm bài).
async function getRecord(studentId, { lesson, practiceSet }) {
  if (!lesson && !practiceSet) throw badRequest("Thiếu tham số lesson");
  const record = await practiceRecord(studentId, { lesson, practiceSet });
  return { ...record, pointsPerCorrect: POINTS_PER_CORRECT, perfectBonus: PERFECT_BONUS };
}

// Nộp bài luyện tập: server chấm lại toàn bộ, lưu lượt, cộng điểm, xét huy hiệu.
async function submitPractice(user, { lesson, practiceSet, answers, durationSeconds }) {
  if (!lesson || !Array.isArray(answers) || answers.length === 0) throw badRequest("Thiếu dữ liệu bài làm");
  const lessonDoc = await Lesson.findById(lesson).select("grade isPublished");
  if (!lessonDoc) throw notFound("Không tìm thấy bài học");
  await assertStudentGrade(user, lessonDoc.grade);
  assertLessonVisible(user, lessonDoc);

  // Câu hỏi của bài (hoặc của bộ luyện tập); đáp án gửi lên mà là câu lạ / bị gửi trùng thì bỏ.
  const questionFilter = { lesson };
  if (practiceSet) {
    const set = await PracticeSet.findById(practiceSet).select("questions isPublished");
    if (!set || !set.isPublished) throw notFound("Không tìm thấy bài luyện tập");
    questionFilter._id = { $in: set.questions };
  }
  const questionMap = new Map((await Question.find(questionFilter)).map((q) => [String(q._id), q]));
  const seen = new Set();
  const validAnswers = answers.filter((a) => {
    const id = String(a.question);
    if (!questionMap.has(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  if (validAnswers.length === 0) throw badRequest("Bài làm không có câu hỏi hợp lệ");

  // Chấm lại ở server, không dùng kết quả trình duyệt gửi.
  const gradedAnswers = validAnswers.map((a) => ({
    question: a.question,
    selectedIndex: a.selectedIndex ?? -1,
    selectedIndexes: a.selectedIndexes || [],
    textAnswer: a.textAnswer || "",
    correct: gradeAnswer(questionMap.get(String(a.question)), a),
  }));
  const score = gradedAnswers.filter((a) => a.correct).length;

  const attempt = await Attempt.create({
    student: user._id,
    lesson,
    practiceSet: practiceSet || undefined,
    answers: gradedAnswers,
    score,
    totalQuestions: gradedAnswers.length,
    durationSeconds: Math.max(0, Math.min(Number(durationSeconds) || 0, MAX_DURATION_SECONDS)),
  });

  const { points: pointsEarned, previousBest, hadPerfect } = await practicePointsEarned(user._id, attempt);
  let totalPoints;
  if (pointsEarned > 0) {
    const updated = await User.findByIdAndUpdate(user._id, { $inc: { points: pointsEarned } }, { returnDocument: "after" }).select("points");
    totalPoints = updated.points;
  }
  const newBadges = await checkAndAwardBadges(user._id);
  await PracticeProgress.deleteOne({ student: user._id, lesson, practiceSet: practiceSet || null }); // nộp xong thì xoá bài làm dở
  return { attempt, newBadges, pointsEarned, totalPoints, previousBest, hadPerfect };
}

// Khách làm thử (chỉ bài isTrial): chấm và trả kết quả, không lưu.
async function submitGuest({ lesson: lessonId, answers, durationSeconds }) {
  if (!lessonId || !Array.isArray(answers) || answers.length === 0) throw badRequest("Thiếu dữ liệu bài làm");
  const lesson = await Lesson.findById(lessonId).select("isTrial isPublished");
  assertLessonVisible(null, lesson);
  if (!lesson || !lesson.isTrial) throw forbidden("Bài học này yêu cầu đăng nhập để làm bài");

  const questionMap = new Map((await Question.find({ _id: { $in: answers.map((a) => a.question) }, lesson: lessonId })).map((q) => [String(q._id), q]));
  const gradedAnswers = answers.map((a) => {
    const q = questionMap.get(String(a.question));
    return {
      question: q
        ? { _id: q._id, type: q.type, text: q.text, choices: q.choices, correctIndex: q.correctIndex, correctIndexes: q.correctIndexes, correctText: q.correctText, explanation: q.explanation }
        : null,
      selectedIndex: a.selectedIndex ?? -1,
      selectedIndexes: a.selectedIndexes || [],
      textAnswer: a.textAnswer || "",
      correct: gradeAnswer(q, a),
    };
  });
  const score = gradedAnswers.filter((a) => a.correct).length;
  return { isGuest: true, lesson: lessonId, answers: gradedAnswers, score, totalQuestions: gradedAnswers.length, durationSeconds: durationSeconds || 0 };
}

// Trang kết quả một lượt luyện tập (kèm nhận xét).
async function getAttempt(user, attemptId) {
  const attempt = await Attempt.findById(attemptId)
    .populate({
      path: "answers.question",
      select: "type text imageUrl choices choiceImages correctIndex correctIndexes correctText explanation lesson",
      populate: { path: "lesson", select: "title order chapter", populate: { path: "chapter", select: "title order" } },
    })
    .populate({ path: "lesson", select: "title subject grade chapter", populate: [{ path: "subject", select: "name slug" }, { path: "grade", select: "name slug" }] })
    .populate("practiceSet", "title");
  if (!attempt) throw notFound("Không tìm thấy lượt làm bài");
  if (String(attempt.student) !== String(user._id) && !isStaff(user)) throw forbidden("Không có quyền xem");
  const percent = attempt.totalQuestions ? Math.round((attempt.score / attempt.totalQuestions) * 100) : 0;
  return {
    ...attempt.toObject(),
    feedback: { percent, ...levelRemark(percent), passed: percent >= PASS_PERCENT, passPercent: PASS_PERCENT, byLesson: await breakdownByLesson(attempt.answers) },
  };
}

// ----- Bài làm dở (thoát ra vào lại vẫn làm tiếp) -----
const progressKey = (studentId, source) => ({ student: studentId, lesson: source.lesson, practiceSet: source.practiceSet || null });

async function getProgress(studentId, query) {
  if (!query.lesson) throw badRequest("Thiếu tham số lesson");
  return PracticeProgress.findOne(progressKey(studentId, query));
}

// Lưu tiến độ: chấm lại ở server, KHÔNG tin cờ "correct" trình duyệt gửi lên.
async function saveProgress(studentId, body) {
  const { lesson, questionOrder, answers, current, elapsedSeconds } = body;
  if (!lesson || !Array.isArray(questionOrder)) throw badRequest("Thiếu dữ liệu tiến trình");
  const list = Array.isArray(answers) ? answers : [];
  const questionMap = new Map((await Question.find({ _id: { $in: list.map((a) => a.question) } })).map((q) => [String(q._id), q]));
  const graded = list.map((a) => ({
    question: a.question,
    selectedIndex: a.selectedIndex ?? -1,
    selectedIndexes: a.selectedIndexes || [],
    textAnswer: a.textAnswer || "",
    correct: gradeAnswer(questionMap.get(String(a.question)), a),
  }));
  return PracticeProgress.findOneAndUpdate(
    progressKey(studentId, body),
    { questionOrder, answers: graded, current: current || 0, elapsedSeconds: elapsedSeconds || 0 },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  );
}

async function clearProgress(studentId, query) {
  if (!query.lesson) throw badRequest("Thiếu tham số lesson");
  await PracticeProgress.deleteOne(progressKey(studentId, query));
  return null;
}

// Danh sách bài đang làm dở (thẻ "Học tiếp").
async function myProgressList(student) {
  const studentId = student._id;
  const gradeId = student.grade?._id || student.grade;
  const list = await PracticeProgress.find({ student: studentId })
    .sort({ updatedAt: -1 })
    .limit(PROGRESS_LIST_LIMIT)
    .populate({ path: "lesson", select: "title subject grade chapter isPublished", populate: [{ path: "subject", select: "name slug" }, { path: "chapter", select: "title" }] })
    .populate("practiceSet", "title isPublished");
  return list
    // bỏ bài đang ẩn, bài của lớp khác (đổi lớp) và bộ luyện tập nháp: bấm vào sẽ bị chặn
    .filter((p) => p.lesson && p.lesson.isPublished !== false && (!gradeId || String(p.lesson.grade) === String(gradeId)) && p.practiceSet?.isPublished !== false)
    .map((p) => ({
      _id: p._id,
      lesson: p.lesson,
      practiceSet: p.practiceSet,
      answered: p.answers.length,
      total: p.questionOrder.length,
      correct: p.answers.filter((a) => a.correct).length,
      updatedAt: p.updatedAt,
    }));
}

// Nhận xét bằng AI cho một lượt luyện tập (chỉ chủ bài làm).
async function aiReview(user, attemptId) {
  const attempt = await Attempt.findById(attemptId).populate({ path: "answers.question", select: "text explanation" }).populate("lesson", "title");
  if (!attempt) throw notFound("Không tìm thấy lượt làm bài");
  if (String(attempt.student) !== String(user._id)) throw forbidden("Không có quyền xem");
  return attemptReview(Attempt, attempt, `luyện tập bài "${attempt.lesson?.title || ""}"`);
}

module.exports = {
  aiReview,
  POINTS_PER_CORRECT,
  PERFECT_BONUS,
  getRecord,
  submitPractice,
  submitGuest,
  getAttempt,
  getProgress,
  saveProgress,
  clearProgress,
  myProgressList,
};
