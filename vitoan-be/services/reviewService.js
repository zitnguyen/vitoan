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
const { notFound } = require("../utils/httpError");

const MASTER_STREAK = 2; // đúng liên tiếp 2 lần sau lần sai cuối → coi như đã nhớ
const POINTS_PER_CORRECT = 2; // ôn đúng một câu được 2 điểm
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
  const usable = await onlyMyGrade(studentId, due);
  return usable.sort((a, b) => b.wrongCount - a.wrongCount || b.lastWrongAt - a.lastWrongAt);
}

// Chỉ ôn câu còn trong ngân hàng, thuộc bài đang hiển thị của lớp em đang chọn.
// Lịch sử lớp cũ (đổi lớp) và câu đã bị xóa vẫn giữ trong dữ liệu nhưng không đưa vào ôn: bấm vào sẽ bị chặn.
async function onlyMyGrade(studentId, due) {
  if (!due.length) return due;
  const [user, questions] = await Promise.all([
    User.findById(studentId).select("grade").lean(),
    Question.find({ _id: { $in: due.map((d) => d.question) } }).select("lesson").lean(),
  ]);
  const filter = { _id: { $in: questions.map((q) => q.lesson).filter(Boolean) }, isPublished: { $ne: false } };
  if (user?.grade) filter.grade = user.grade;
  const lessons = new Set((await Lesson.find(filter).select("_id").lean()).map((l) => String(l._id)));
  const ok = new Set(questions.filter((q) => lessons.has(String(q.lesson))).map((q) => String(q._id)));
  return due.filter((d) => ok.has(String(d.question)));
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
  return { due: due.length, byLesson: top.map(([id, count]) => ({ lesson: id, title: titleOf.get(id) || "", count })) };
}

// Một phiên ôn: hỏi đủ mọi câu đang cần ôn, câu sai nhiều đứng trước (bỏ câu chọn nhiều đáp án).
// Có lessonId (bấm vào một bài trên trang ôn tập) → chỉ hỏi câu sai của bài đó.
async function startSession(studentId, lessonId) {
  let due = await reviewQueue(studentId);
  if (lessonId) {
    const ofLesson = await Question.find({ _id: { $in: due.map((d) => d.question) }, lesson: lessonId }).select("_id").lean();
    const wanted = new Set(ofLesson.map((q) => String(q._id)));
    due = due.filter((d) => wanted.has(String(d.question)));
  }
  const ids = due.map((d) => d.question);
  const byId = new Map((await Question.find({ _id: { $in: ids } }).lean()).map((q) => [String(q._id), q]));
  const questions = ids.map((id) => byId.get(String(id))).filter((q) => q && q.type !== "multi_choice").map(publicQuestion);
  return { questions, totalDue: due.length };
}

// Trả lời một câu ôn: chấm, ghi log, cộng điểm, xem đã nhớ chưa.
async function answer(studentId, body) {
  const q = await Question.findById(body.question);
  if (!q) throw notFound("Không tìm thấy câu hỏi");
  // Chỉ chấm câu đang nằm trong danh sách cần ôn, tránh dùng đường này để xem đáp án câu bất kỳ.
  const queue = await reviewQueue(studentId);
  if (!queue.some((d) => String(d.question) === String(q._id))) throw notFound("Câu này không nằm trong danh sách cần ôn");
  const correct = gradeAnswer(q, body);
  const paid = correct; // đúng câu nào cộng điểm câu đó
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
