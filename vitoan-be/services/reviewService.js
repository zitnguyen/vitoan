// ============================================================================
// ÔN LẠI CÂU SAI: câu từng sai mà chưa làm đúng lại thì còn phải ôn. Làm đúng một lần là hết (kể cả làm đúng khi luyện tập hay kiểm tra).
// ============================================================================
const Attempt = require("../models/Attempt");
const TestAttempt = require("../models/TestAttempt");
const ReviewLog = require("../models/ReviewLog");
const Question = require("../models/Question");
const Lesson = require("../models/Lesson");
const User = require("../models/User");
const { gradeAnswer } = require("../utils/grading");
const { notFound } = require("../utils/httpError");

const MASTER_STREAK = 1; // đúng 1 lần sau lần sai cuối → coi như đã nhớ, câu đó hết khỏi danh sách cần ôn
const POINTS_PER_CORRECT = 2; // ôn đúng một câu được 2 điểm
const MAX_LESSONS = 60; // danh sách bài cần ôn trả về tối đa 60 bài
const SESSION_SIZE = 10; // mỗi lượt ôn tối đa 10 câu, còn lại để lượt sau

// Đề gửi xuống: không có đáp án.
const publicQuestion = (q) => ({ _id: q._id, type: q.type, text: q.text, audioText: q.audioText, imageUrl: q.imageUrl, choices: q.choices, choiceImages: q.choiceImages });

// Phân loại mọi câu em từng sai: còn phải ôn (due) hay đã nhớ chắc (mastered).
// Gom mọi lần trả lời (luyện tập, kiểm tra, ôn tập) theo câu. Đây là nguồn duy nhất cho "câu cần ôn" lẫn thống kê.
async function classifyWrongQuestions(studentId) {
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
  const mastered = [];
  for (const [question, list] of events) {
    list.sort((a, b) => a.t - b.t);
    let lastWrong = -1;
    list.forEach((e, i) => {
      if (!e.correct) lastWrong = i;
    });
    if (lastWrong < 0) continue; // chưa từng sai
    const correctAfter = list.length - 1 - lastWrong;
    const item = { question, wrongCount: list.filter((e) => !e.correct).length, lastWrongAt: list[lastWrong].t, correctAfter };
    if (correctAfter >= MASTER_STREAK) mastered.push(item); // đã nhớ
    else due.push(item);
  }
  return { due, mastered };
}

// Hàng đợi câu cần ôn. Ưu tiên câu sai nhiều lần, rồi câu sai gần đây.
async function reviewQueue(studentId) {
  const { due } = await classifyWrongQuestions(studentId);
  const usable = await onlyMyGrade(studentId, due);
  return usable.sort((a, b) => b.wrongCount - a.wrongCount || b.lastWrongAt - a.lastWrongAt);
}

// Trạng thái ôn của em cho thống kê: tập id câu đã nhớ chắc và tập id câu còn phải ôn (cùng phạm vi lớp với hàng đợi ôn).
async function reviewState(studentId) {
  const { due, mastered } = await classifyWrongQuestions(studentId);
  const [dueOk, masteredOk] = await Promise.all([onlyMyGrade(studentId, due), onlyMyGrade(studentId, mastered)]);
  return { dueIds: new Set(dueOk.map((d) => String(d.question))), masteredIds: new Set(masteredOk.map((d) => String(d.question))) };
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
// mastered = số câu từng sai mà nay đã nhớ chắc (để phân biệt "em ôn xong hết" với "em chưa có câu sai nào").
async function summary(studentId) {
  const { due: rawDue, mastered: rawMastered } = await classifyWrongQuestions(studentId);
  const [due, mastered] = await Promise.all([onlyMyGrade(studentId, rawDue), onlyMyGrade(studentId, rawMastered)]);
  const qs = await Question.find({ _id: { $in: [...due, ...mastered].map((d) => d.question) } }).select("lesson").lean();
  const lessonOf = new Map(qs.filter((q) => q.lesson).map((q) => [String(q._id), String(q.lesson)]));
  const lessonDocs = await Lesson.find({ _id: { $in: [...new Set(lessonOf.values())] } }).select("title subject").lean();
  const info = new Map(lessonDocs.map((l) => [String(l._id), { title: l.title, subject: String(l.subject) }]));

  // Đếm theo bài (chỉ câu còn phải ôn) và theo môn, để trang Ôn tập chia Toán / Tiếng Việt mà không phải gọi lại.
  const overall = new Map();
  const subj = new Map(); // subjectId -> { due, mastered, lessons: Map }
  const slot = (sid) => {
    if (!subj.has(sid)) subj.set(sid, { due: 0, mastered: 0, lessons: new Map() });
    return subj.get(sid);
  };
  for (const d of due) {
    const l = lessonOf.get(String(d.question));
    const meta = l && info.get(l);
    if (!meta) continue;
    overall.set(l, (overall.get(l) || 0) + 1);
    const s = slot(meta.subject);
    s.due += 1;
    s.lessons.set(l, (s.lessons.get(l) || 0) + 1);
  }
  for (const m of mastered) {
    const meta = info.get(lessonOf.get(String(m.question)));
    if (meta) slot(meta.subject).mastered += 1;
  }
  const toList = (map) =>
    [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_LESSONS)
      .map(([id, count]) => ({ lesson: id, title: info.get(id)?.title || "", count }));
  const bySubject = {};
  for (const [sid, v] of subj) bySubject[sid] = { due: v.due, mastered: v.mastered, byLesson: toList(v.lessons) };
  return { due: due.length, mastered: mastered.length, byLesson: toList(overall), bySubject };
}

// Một phiên ôn: tối đa SESSION_SIZE câu, câu sai nhiều đứng trước (gồm cả câu chọn nhiều đáp án).
// Có lessonId (bấm vào một bài trên trang ôn tập) → chỉ hỏi câu sai của bài đó.
async function startSession(studentId, lessonId, subjectId) {
  let due = await reviewQueue(studentId);
  if (subjectId && !lessonId) {
    // Ôn theo môn: chỉ câu sai thuộc các bài của môn đó.
    const lessonIds = new Set((await Lesson.find({ subject: subjectId }).select("_id").lean()).map((l) => String(l._id)));
    const ofSubject = (await Question.find({ _id: { $in: due.map((d) => d.question) } }).select("lesson").lean()).filter((q) => lessonIds.has(String(q.lesson)));
    const wanted = new Set(ofSubject.map((q) => String(q._id)));
    due = due.filter((d) => wanted.has(String(d.question)));
  }
  if (lessonId) {
    const ofLesson = await Question.find({ _id: { $in: due.map((d) => d.question) }, lesson: lessonId }).select("_id").lean();
    const wanted = new Set(ofLesson.map((q) => String(q._id)));
    due = due.filter((d) => wanted.has(String(d.question)));
  }
  const ids = due.map((d) => d.question);
  const byId = new Map((await Question.find({ _id: { $in: ids } }).lean()).map((q) => [String(q._id), q]));
  const questions = ids.map((id) => byId.get(String(id))).filter(Boolean).slice(0, SESSION_SIZE).map(publicQuestion);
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

  // Không cần dựng lại cả hàng đợi: câu này đúng thì số lần đúng liên tiếp tăng 1, sai thì về 0.
  const item = queue.find((d) => String(d.question) === String(q._id));
  const correctAfter = correct ? item.correctAfter + 1 : 0;
  const mastered = correct && correctAfter >= MASTER_STREAK;
  return {
    correct,
    correctIndex: q.correctIndex,
    correctIndexes: q.correctIndexes,
    correctText: q.correctText,
    explanation: q.explanation || "",
    mastered,
    needMore: correct && !mastered ? MASTER_STREAK - correctAfter : 0,
    pointsEarned: paid ? POINTS_PER_CORRECT : 0,
    totalDue: queue.length - (mastered ? 1 : 0),
  };
}

module.exports = { MASTER_STREAK, SESSION_SIZE, reviewQueue, reviewState, summary, startSession, answer };
