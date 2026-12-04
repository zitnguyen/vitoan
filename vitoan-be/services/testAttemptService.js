// ============================================================================
// LÀM BÀI KIỂM TRA: nộp bài, xem kết quả, nhận xét AI, lịch sử.
// ============================================================================
const Question = require("../models/Question");
const Test = require("../models/Test");
const TestAttempt = require("../models/TestAttempt");
const User = require("../models/User");
const { gradeAnswer } = require("../utils/grading");
const { isStaff } = require("../utils/rbac");
const { badRequest, forbidden, notFound } = require("../utils/httpError");
const { chatCompletion } = require("./ai/gemini");
const { buildTestFeedback } = require("./analysisService");
const { checkAndAwardBadges } = require("./badgeService");
const { learningStatus } = require("./testService");

const TEST_POINTS_PER_CORRECT = 15; // mỗi câu vượt kỷ lục được 15 điểm
const TEST_PERFECT_BONUS = 30; // lần đầu đạt tuyệt đối thêm 30
const MAX_DURATION_SECONDS = 6 * 3600;
const HISTORY_LIMIT = 50;

// Điểm thưởng = phần vượt kỷ lục cũ của đề × 15, lần đầu tuyệt đối +30.
async function testPointsEarned(studentId, attempt) {
  const previous = await TestAttempt.find({ student: studentId, test: attempt.test, _id: { $ne: attempt._id } }).select("score totalQuestions").lean();
  const prevBest = previous.reduce((m, a) => Math.max(m, a.score), 0);
  const hadPerfect = previous.some((a) => a.totalQuestions > 0 && a.score === a.totalQuestions);
  let points = Math.max(0, attempt.score - prevBest) * TEST_POINTS_PER_CORRECT;
  if (attempt.totalQuestions > 0 && attempt.score === attempt.totalQuestions && !hadPerfect) points += TEST_PERFECT_BONUS;
  return { points, previousBest: prevBest };
}

// Nộp bài kiểm tra.
async function submitTest(user, { test: testId, answers, durationSeconds }) {
  if (!testId || !Array.isArray(answers) || answers.length === 0) throw badRequest("Thiếu dữ liệu bài làm");
  const test = await Test.findById(testId).select("_id questions subject grade chapter semester isActive");
  if (!test || (!test.isActive && !isStaff(user))) throw notFound("Không tìm thấy bài kiểm tra");
  // Khoá ở server: chưa học đủ bài thì không nộp được (kể cả gọi thẳng API).
  if (user.role === "Student" && (await learningStatus(test, user._id)).locked) {
    throw forbidden("Em cần học xong các bài trong phạm vi đề trước khi nộp bài kiểm tra");
  }

  // Chấm theo danh sách câu CỦA ĐỀ; câu học sinh không gửi = trả lời rỗng = sai.
  const questionMap = new Map((await Question.find({ _id: { $in: test.questions } })).map((q) => [String(q._id), q]));
  const givenById = new Map();
  for (const a of answers) if (!givenById.has(String(a.question))) givenById.set(String(a.question), a);
  const gradedAnswers = test.questions.map((id) => {
    const a = givenById.get(String(id)) || {};
    return {
      question: id,
      selectedIndex: a.selectedIndex ?? -1,
      selectedIndexes: a.selectedIndexes || [],
      textAnswer: a.textAnswer || "",
      correct: gradeAnswer(questionMap.get(String(id)), a),
    };
  });
  const score = gradedAnswers.filter((a) => a.correct).length;

  const attempt = await TestAttempt.create({
    student: user._id,
    test: testId,
    answers: gradedAnswers,
    score,
    totalQuestions: gradedAnswers.length,
    durationSeconds: Math.max(0, Math.min(Number(durationSeconds) || 0, MAX_DURATION_SECONDS)),
  });

  // Admin làm thử không cộng điểm/huy hiệu.
  let pointsEarned = 0;
  let previousBest = 0;
  let totalPoints;
  let newBadges = [];
  if (user.role === "Student") {
    ({ points: pointsEarned, previousBest } = await testPointsEarned(user._id, attempt));
    if (pointsEarned > 0) {
      const updated = await User.findByIdAndUpdate(user._id, { $inc: { points: pointsEarned } }, { returnDocument: "after" }).select("points");
      totalPoints = updated.points;
    }
    newBadges = await checkAndAwardBadges(user._id);
  }
  return { attempt, newBadges, pointsEarned, previousBest, totalPoints };
}

// Chỉ chủ bài làm hoặc admin mới xem được.
function assertCanView(attempt, user) {
  if (!attempt) throw notFound("Không tìm thấy lượt làm bài");
  if (String(attempt.student) !== String(user._id) && !isStaff(user)) throw forbidden("Không có quyền xem");
}

// Trang kết quả: nhận xét + so sánh với các lượt làm trước của cùng đề.
async function getTestAttempt(user, attemptId) {
  const attempt = await TestAttempt.findById(attemptId)
    .populate({
      path: "answers.question",
      select: "type text imageUrl choices choiceImages correctIndex correctIndexes correctText explanation lesson",
      populate: { path: "lesson", select: "title order chapter", populate: { path: "chapter", select: "title order" } },
    })
    .populate({
      path: "test",
      select: "title testType level subject grade chapter",
      populate: [{ path: "subject", select: "name slug" }, { path: "grade", select: "name slug" }, { path: "chapter", select: "title" }],
    });
  assertCanView(attempt, user);
  const allAttempts = await TestAttempt.find({ student: attempt.student, test: attempt.test?._id })
    .select("score totalQuestions durationSeconds createdAt answers")
    .sort({ createdAt: -1 })
    .lean();
  const previous = allAttempts.filter((a) => a.createdAt < attempt.createdAt);
  return {
    ...attempt.toObject(),
    feedback: await buildTestFeedback(attempt, previous),
    history: allAttempts.map((a) => ({ _id: a._id, score: a.score, totalQuestions: a.totalQuestions, durationSeconds: a.durationSeconds, createdAt: a.createdAt })),
  };
}

// Nhận xét bằng AI.
async function aiReview(user, attemptId) {
  const attempt = await TestAttempt.findById(attemptId).populate({ path: "answers.question", select: "type text explanation" }).populate("test", "title");
  assertCanView(attempt, user);
  const wrongTopics = attempt.answers
    .filter((a) => !a.correct && a.question)
    .map((a) => `- ${a.question.text}${a.question.explanation ? ` (Kiến thức: ${a.question.explanation})` : ""}`)
    .join("\n");
  const prompt = `Học sinh vừa làm bài kiểm tra "${attempt.test?.title || ""}", đạt ${attempt.score}/${attempt.totalQuestions} câu đúng.
${wrongTopics ? `Các câu làm sai:\n${wrongTopics}` : "Học sinh làm đúng hết tất cả các câu."}
Hãy viết một nhận xét ngắn gọn (3-4 câu), động viên học sinh, chỉ ra điểm cần cải thiện (nếu có) và gợi ý nội dung nên ôn tập lại. Dùng tiếng Việt, giọng điệu thân thiện với trẻ em.`;
  return { review: await chatCompletion([{ role: "user", content: prompt }], { maxTokens: 300 }) };
}

async function myHistory(studentId, testId) {
  const filter = { student: studentId };
  if (testId) filter.test = testId;
  const [attempts, total] = await Promise.all([
    TestAttempt.find(filter)
      .select("-answers")
      .populate({ path: "test", select: "title testType level subject", populate: { path: "subject", select: "name slug" } })
      .sort({ createdAt: -1 })
      .limit(HISTORY_LIMIT),
    TestAttempt.countDocuments(filter),
  ]);
  return { attempts, total };
}

module.exports = { submitTest, getTestAttempt, aiReview, myHistory };
