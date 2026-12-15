// ============================================================================
// THỐNG KÊ HỌC TẬP CỦA HỌC SINH: lịch sử, tổng kết luyện tập, biểu đồ 14 ngày, lỗi sai.
// ============================================================================
const Attempt = require("../models/Attempt");
const TestAttempt = require("../models/TestAttempt");
const Subject = require("../models/Subject");
const User = require("../models/User");
const { vnDayKey, prevDayKey } = require("../utils/vnDate");
const { chatCompletion } = require("./ai/gemini");
const { computeStreak } = require("./badgeService");
const { weakKnowledge, weakReviewPrompt } = require("./analysisService");

const HISTORY_LIMIT = 50;
const RECENT_DAYS = 14; // biểu đồ 14 ngày gần nhất
const WEAK_REVIEW_TTL_MS = 24 * 60 * 60 * 1000; // nhận xét AI giữ 1 ngày nếu dữ liệu không đổi
const weakReviewCache = new Map();

const percentOf = (correct, total) => (total ? Math.round((correct / total) * 100) : 0);

// 14 "YYYY-MM-DD" gần nhất, cũ → mới, theo giờ Việt Nam.
function recentDayKeys(n = RECENT_DAYS) {
  const days = [];
  let key = vnDayKey(new Date());
  for (let i = 0; i < n; i += 1) {
    days.unshift(key);
    key = prevDayKey(key);
  }
  return days;
}

async function myHistory(studentId) {
  const [attempts, total] = await Promise.all([
    Attempt.find({ student: studentId })
      .populate({ path: "lesson", select: "title subject", populate: { path: "subject", select: "name slug" } })
      .populate("practiceSet", "title")
      .sort({ createdAt: -1 })
      .limit(HISTORY_LIMIT),
    Attempt.countDocuments({ student: studentId }),
  ]);
  return { attempts, total };
}

// Lời nhận xét tự động cho trang tổng kết luyện tập.
function summaryRemarks({ totalAttempts, accuracy, trendDiff, weakest, activeDays }) {
  if (totalAttempts === 0) return ["Em chưa làm bài luyện tập nào — hãy bắt đầu từ một bài học để ViToan nhận xét nhé!"];
  const remarks = [];
  if (accuracy >= 85) remarks.push(`Em trả lời đúng ${accuracy}% số câu — kết quả rất tốt, hãy thử thêm bài khó hơn.`);
  else if (accuracy >= 60) remarks.push(`Em trả lời đúng ${accuracy}% số câu — khá ổn, ôn lại các câu sai sẽ giúp em lên cao hơn.`);
  else remarks.push(`Em mới đúng ${accuracy}% số câu — hãy xem lại lý thuyết và video trước khi luyện tập tiếp.`);
  if (trendDiff !== null) {
    if (trendDiff >= 5) remarks.push(`Gần đây em tiến bộ rõ rệt (+${trendDiff}% so với trước đó). Cố lên nhé!`);
    else if (trendDiff <= -5) remarks.push(`Gần đây kết quả giảm ${-trendDiff}% so với trước — hãy làm chậm và đọc kỹ đề hơn.`);
    else remarks.push("Kết quả gần đây khá ổn định.");
  }
  if (weakest[0] && weakest[0].accuracy < 70) remarks.push(`Bài em cần luyện thêm nhất: "${weakest[0].title}" (đúng ${weakest[0].accuracy}%).`);
  if (activeDays >= 5) remarks.push(`Em luyện tập ${activeDays}/14 ngày gần đây — thói quen rất tốt!`);
  else if (activeDays <= 2) remarks.push("Em nên luyện tập đều đặn mỗi ngày một ít để nhớ lâu hơn.");
  return remarks;
}

// Tổng kết luyện tập: tỉ lệ đúng, bài luyện nhiều nhất / yếu nhất, 14 ngày, xu hướng.
async function practiceSummary(studentId) {
  const attempts = await Attempt.find({ student: studentId })
    .select("lesson score totalQuestions durationSeconds createdAt")
    .populate({ path: "lesson", select: "title chapter order subject grade", populate: { path: "subject", select: "name slug" } })
    .sort({ createdAt: 1 })
    .lean();
  const totalAttempts = attempts.length;
  const correct = attempts.reduce((s, a) => s + a.score, 0);
  const questions = attempts.reduce((s, a) => s + a.totalQuestions, 0);
  const accuracy = percentOf(correct, questions);
  const seconds = attempts.reduce((s, a) => s + (a.durationSeconds || 0), 0);

  // Theo từng bài
  const byLessonMap = new Map();
  for (const a of attempts) {
    if (!a.lesson) continue;
    const key = String(a.lesson._id);
    const g = byLessonMap.get(key) || { lesson: key, title: a.lesson.title, subject: a.lesson.subject?.name || "", attempts: 0, correct: 0, total: 0 };
    g.attempts += 1;
    g.correct += a.score;
    g.total += a.totalQuestions;
    byLessonMap.set(key, g);
  }
  const byLesson = [...byLessonMap.values()].map((g) => ({ ...g, wrong: g.total - g.correct, accuracy: percentOf(g.correct, g.total) }));
  // Hai danh sách gợi ý có link mở bài nên chỉ lấy bài của lớp đang học (số tổng vẫn tính mọi lượt).
  const myGrade = (await User.findById(studentId).select("grade").lean())?.grade;
  const gradeOfLesson = new Map(attempts.filter((a) => a.lesson).map((a) => [String(a.lesson._id), String(a.lesson.grade)]));
  const openable = byLesson.filter((g) => !myGrade || gradeOfLesson.get(g.lesson) === String(myGrade));
  const mostPracticed = [...openable].sort((x, y) => y.attempts - x.attempts).slice(0, 5);
  const weakest = openable.filter((g) => g.total >= 5).sort((x, y) => x.accuracy - y.accuracy).slice(0, 5);

  // 14 ngày gần nhất
  const dayMap = new Map(recentDayKeys().map((d) => [d, { day: d, attempts: 0, correct: 0, total: 0 }]));
  for (const a of attempts) {
    const d = dayMap.get(vnDayKey(a.createdAt));
    if (d) {
      d.attempts += 1;
      d.correct += a.score;
      d.total += a.totalQuestions;
    }
  }
  const recentDays = [...dayMap.values()];
  const activeDays = recentDays.filter((d) => d.attempts > 0).length;

  // Xu hướng: 5 lượt gần nhất so với 5 lượt trước đó
  const pct = (list) => {
    const t = list.reduce((s, a) => s + a.totalQuestions, 0);
    return t ? Math.round((list.reduce((s, a) => s + a.score, 0) / t) * 100) : null;
  };
  const last5 = attempts.slice(-5);
  const prev5 = attempts.slice(-10, -5);
  const trendDiff = last5.length >= 3 && prev5.length >= 3 ? pct(last5) - pct(prev5) : null;

  return {
    totalAttempts,
    correct,
    wrong: questions - correct,
    questions,
    accuracy,
    seconds,
    mostPracticed,
    weakest,
    recentDays,
    activeDays,
    trendDiff,
    remarks: summaryRemarks({ totalAttempts, accuracy, trendDiff, weakest, activeDays }),
  };
}

// Trang Thống kê: số lượt, % trung bình, chuỗi ngày, theo môn, 14 ngày.
async function stats(studentId) {
  // Đếm cùng một kiểu với phần "kiến thức hay sai": chỉ lớp đang học, gồm cả luyện tập và kiểm tra.
  const [practice, tests, user] = await Promise.all([
    Attempt.find({ student: studentId }).select("lesson score totalQuestions createdAt").populate("lesson", "subject grade").lean(),
    TestAttempt.find({ student: studentId }).select("test score totalQuestions createdAt").populate("test", "subject grade").lean(),
    User.findById(studentId).select("grade").lean(),
  ]);
  const attempts = [...practice.map((a) => ({ ...a, source: a.lesson })), ...tests.map((a) => ({ ...a, source: a.test }))].filter(
    (a) => a.totalQuestions > 0 && (!user?.grade || String(a.source?.grade) === String(user.grade)),
  );
  const totalAttempts = attempts.length;
  const avgPercent = totalAttempts ? Math.round((attempts.reduce((sum, a) => sum + a.score / a.totalQuestions, 0) / totalAttempts) * 100) : 0;
  const streak = await computeStreak(studentId);

  const bySubjectAgg = new Map();
  for (const a of attempts) {
    const sid = a.source?.subject ? String(a.source.subject) : null;
    if (!sid) continue;
    const entry = bySubjectAgg.get(sid) || { count: 0, correct: 0, total: 0 };
    entry.count += 1;
    entry.correct += a.score;
    entry.total += a.totalQuestions;
    bySubjectAgg.set(sid, entry);
  }
  const subjects = await Subject.find({ _id: { $in: [...bySubjectAgg.keys()] } });
  const subjectNameById = new Map(subjects.map((s) => [String(s._id), s.name]));
  const bySubject = [...bySubjectAgg.entries()].map(([sid, v]) => ({ subject: subjectNameById.get(sid) || "Khác", count: v.count, avgPercent: percentOf(v.correct, v.total) }));

  const attemptsByDay = new Map();
  for (const a of attempts) {
    const key = vnDayKey(a.createdAt);
    attemptsByDay.set(key, [...(attemptsByDay.get(key) || []), a]);
  }
  const byDate = recentDayKeys().map((date) => {
    const dayAttempts = attemptsByDay.get(date) || [];
    const correct = dayAttempts.reduce((sum, a) => sum + a.score, 0);
    const total = dayAttempts.reduce((sum, a) => sum + a.totalQuestions, 0);
    return { date, attempts: dayAttempts.length, avgPercent: percentOf(correct, total) };
  });

  return { totalAttempts, avgPercent, streak, bySubject, byDate };
}

// Lỗi sai (luyện tập + kiểm tra) gom theo bài/chủ đề.
async function myWeakKnowledge(studentId, subject) {
  const [attempts, testAttempts, user] = await Promise.all([
    Attempt.find({ student: studentId }).select("answers").lean(),
    TestAttempt.find({ student: studentId }).select("answers").lean(),
    User.findById(studentId).select("grade").lean(),
  ]);
  return weakKnowledge([...attempts, ...testAttempts], { subject, grade: user?.grade });
}

// Nhận xét lỗi sai bằng AI (giữ trong bộ nhớ 1 ngày nếu số liệu không đổi).
async function myWeakReview(studentId, subject = "") {
  const statsData = await myWeakKnowledge(studentId, subject || undefined);
  if (statsData.totalAnswered === 0) return { review: "" };
  const sig = `${statsData.totalAnswered}:${statsData.totalWrong}`;
  const key = `${studentId}|${subject}`;
  const hit = weakReviewCache.get(key);
  if (hit && hit.sig === sig && Date.now() - hit.at < WEAK_REVIEW_TTL_MS) return { review: hit.review, cached: true };

  const subjectName = subject ? (await Subject.findById(subject).select("name").lean())?.name : "";
  const review = (await chatCompletion([{ role: "user", content: weakReviewPrompt(statsData, subjectName) }], { maxTokens: 700, temperature: 0.6 })).trim();
  weakReviewCache.set(key, { sig, review, at: Date.now() });
  return { review };
}

const historyReviewCache = new Map(); // studentId -> { sig, review }

// Nhận xét AI cho trang Lịch sử làm bài, viết lại khi số liệu thay đổi.
async function myHistoryReview(studentId) {
  const s = await practiceSummary(studentId);
  if (!s.totalAttempts) return { review: "" };
  const { remarks, ...data } = s;
  const sig = JSON.stringify(data);
  const key = String(studentId);
  const hit = historyReviewCache.get(key);
  if (hit?.sig === sig) return { review: hit.review };
  const prompt = `Đây là số liệu luyện tập của một học sinh tiểu học (JSON): ${sig}
Hãy viết nhận xét gồm 3 ý ngắn, mỗi ý một dòng, không đánh số, không dùng ký hiệu markdown, chỉ dựa trên số liệu trên: mức làm đúng, xu hướng gần đây và bài nên luyện thêm. Bài làm là chọn/điền đáp án trên máy: chỉ nhận xét dựa trên dữ liệu ở trên, không nhắc đến chữ viết hay điều không có trong dữ liệu. Gọi học sinh là "em", tiếng Việt thân thiện.`;
  const review = await chatCompletion([{ role: "user", content: prompt }], { maxTokens: 350, temperature: 0.6 });
  historyReviewCache.set(key, { sig, review });
  return { review };
}

module.exports = { myHistoryReview, myHistory, practiceSummary, stats, myWeakKnowledge, myWeakReview };
