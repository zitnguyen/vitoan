// ============================================================================
// ÔN LẠI CÂU SAI: câu từng sai mà chưa đúng liên tiếp đủ 2 lần thì còn phải ôn.
// ============================================================================
const Attempt = require("../models/Attempt");
const TestAttempt = require("../models/TestAttempt");
const ReviewLog = require("../models/ReviewLog");
const Question = require("../models/Question");
const Lesson = require("../models/Lesson");
const User = require("../models/User");
const { gradeAnswer } = require("../utils/grading");
const { todayStart } = require("../utils/vnDate");
const { notFound } = require("../utils/httpError");

const MASTER_STREAK = 2; // đúng liên tiếp 2 lần sau lần sai cuối → coi như đã nhớ
const SESSION_SIZE = 10; // mỗi phiên ôn 10 câu
const POINTS_PER_CORRECT = 2; // ôn đúng một câu được 2 điểm
const DAILY_PAID = 10; // tối đa 10 câu có thưởng mỗi ngày
const TOP_LESSONS = 6;

// Đề gửi xuống: không có đáp án.
const publicQuestion = (q) => ({ _id: q._id, type: q.type, text: q.text, audioText: q.audioText, imageUrl: q.imageUrl, choices: q.choices, choiceImages: q.choiceImages });

// Hàng đợi câu cần ôn: gom mọi lần trả lời (luyện tập, kiểm tra, ôn tập) theo câu.
async function reviewQueue(studentId) {
  const [attempts, tests, logs] = await Promise.all([
    Attempt.find({ student: studentId }).select("answers createdAt").lean(),
    TestAttempt.find({ student: studentId }).select("answers createdAt").lean(),
    ReviewLog.find({ student: studentId }).select("question correct createdAt").lean(),
  ]);
  const events = new Map(); // questionId -> [{ t, correct }]
  const push = (q, t, correct) => {
    const key = String(q);
    if (!events.has(key)) events.set(key, []);
    events.get(key).push({ t: new Date(t).getTime(), correct });
  };
  for (const a of attempts) for (const x of a.answers) push(x.question, a.createdAt, !!x.correct);
  for (const a of tests) for (const x of a.answers) push(x.question, a.createdAt, !!x.correct);
  for (const l of logs) push(l.question, l.createdAt, !!l.correct);

  const due = [];
  for (const [question, list] of events) {
    list.sort((a, b) => a.t - b.t);
    let lastWrong = -1;
    list.forEach((e, i) => {
      if (!e.correct) lastWrong = i;
    });
    if (lastWrong < 0) continue; // chưa từng sai
    const correctAfter = list.length - 1 - lastWrong;
    if (correctAfter >= MASTER_STREAK) continue; // đã nhớ
    due.push({ question, wrongCount: list.filter((e) => !e.correct).length, lastWrongAt: list[lastWrong].t, correctAfter });
  }
  // Ưu tiên câu sai nhiều lần, rồi câu sai gần đây
  return due.sort((a, b) => b.wrongCount - a.wrongCount || b.lastWrongAt - a.lastWrongAt);
}

// Tổng quan: bao nhiêu câu cần ôn, gom theo bài để em thấy mình yếu phần nào.
async function summary(studentId) {
  const due = await reviewQueue(studentId);
  const qs = await Question.find({ _id: { $in: due.map((d) => d.question) } }).select("lesson").lean();
  const lessonOf = new Map(qs.filter((q) => q.lesson).map((q) => [String(q._id), String(q.lesson)]));
  const tally = new Map();
  for (const d of due) {
    const l = lessonOf.get(String(d.question));
    if (l) tally.set(l, (tally.get(l) || 0) + 1);
  }
  const top = [...tally.entries()].sort((a, b) => b[1] - a[1]).slice(0, TOP_LESSONS);
  const titleOf = new Map((await Lesson.find({ _id: { $in: top.map(([id]) => id) } }).select("title").lean()).map((l) => [String(l._id), l.title]));
  return { due: due.length, sessionSize: SESSION_SIZE, byLesson: top.map(([id, count]) => ({ lesson: id, title: titleOf.get(id) || "", count })) };
}

// Một phiên ôn: 10 câu cần ôn nhất (bỏ câu chọn nhiều đáp án).
async function startSession(studentId) {
  const due = await reviewQueue(studentId);
  const ids = due.slice(0, SESSION_SIZE).map((d) => d.question);
  const byId = new Map((await Question.find({ _id: { $in: ids } }).lean()).map((q) => [String(q._id), q]));
  const questions = ids.map((id) => byId.get(String(id))).filter((q) => q && q.type !== "multi_choice").map(publicQuestion);
  return { questions, totalDue: due.length };
}

// Trả lời một câu ôn: chấm, ghi log, cộng điểm (tối đa 10 câu có thưởng/ngày), xem đã nhớ chưa.
async function answer(studentId, body) {
  const q = await Question.findById(body.question);
  if (!q) throw notFound("Không tìm thấy câu hỏi");
  const correct = gradeAnswer(q, body);
  const paidToday = await ReviewLog.countDocuments({ student: studentId, paid: true, createdAt: { $gte: todayStart() } });
  const paid = correct && paidToday < DAILY_PAID;
  await ReviewLog.create({ student: studentId, question: q._id, correct, paid });
  if (paid) await User.updateOne({ _id: studentId }, { $inc: { points: POINTS_PER_CORRECT } });

  const due = await reviewQueue(studentId);
  const stillDue = due.find((d) => String(d.question) === String(q._id));
  return {
    correct,
    correctIndex: q.correctIndex,
    correctText: q.correctText,
    explanation: q.explanation || "",
    mastered: correct && !stillDue,
    needMore: correct && stillDue ? MASTER_STREAK - stillDue.correctAfter : 0,
    pointsEarned: paid ? POINTS_PER_CORRECT : 0,
    totalDue: due.length,
  };
}

module.exports = { MASTER_STREAK, reviewQueue, summary, startSession, answer };
