// ============================================================================
// THỐNG KÊ HỌC TẬP CỦA HỌC SINH: lịch sử, tổng kết luyện tập, biểu đồ 14 ngày, lỗi sai.
// ============================================================================
const Attempt = require("../models/Attempt");
const TestAttempt = require("../models/TestAttempt");
const Subject = require("../models/Subject");
const User = require("../models/User");
const { vnDayKey, prevDayKey } = require("../utils/vnDate");
const { computeStreak } = require("./badgeService");
const { weakKnowledge, validQuestionIds } = require("./analysisService");
const { reviewState, SESSION_SIZE } = require("./reviewService");

const HISTORY_LIMIT = 50;
const RECENT_DAYS = 14; // biểu đồ 14 ngày gần nhất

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

// Gộp các lượt làm bài thành số câu, số câu đúng, % đúng (đếm theo từng CÂU, không lấy trung bình điểm từng bài).
// Mỗi lượt đã được rút về { questions, score } chỉ gồm các câu còn hợp lệ (xem validQuestionIds).
function tally(list) {
  const questions = list.reduce((n, a) => n + a.totalQuestions, 0);
  const correct = list.reduce((n, a) => n + a.score, 0);
  return { attempts: list.length, questions, correct, accuracy: questions ? percentOf(correct, questions) : null };
}

// Mọi lượt làm bài (luyện tập + kiểm tra) của em trong lớp hiện tại, chỉ tính các câu còn hợp lệ.
// Thống kê và Lịch sử cùng dùng hàm này nên cùng một bộ lọc luôn ra cùng một con số.
// Mỗi lượt: { _id, kind: "practice" | "test", title, subjectId, createdAt, ids, totalQuestions, score }
async function validAttempts(studentId, subject = "") {
  const [practice, tests, user] = await Promise.all([
    Attempt.find({ student: studentId }).select("lesson answers createdAt").populate("lesson", "subject grade title").lean(),
    TestAttempt.find({ student: studentId }).select("test answers createdAt").populate("test", "subject grade title").lean(),
    User.findById(studentId).select("grade").lean(),
  ]);
  let raw = [
    ...practice.map((a) => ({ ...a, kind: "practice", source: a.lesson })),
    ...tests.map((a) => ({ ...a, kind: "test", source: a.test })),
  ].filter((a) => !user?.grade || String(a.source?.grade) === String(user.grade));
  if (subject) raw = raw.filter((a) => String(a.source?.subject) === String(subject));
  const valid = await validQuestionIds([...new Set(raw.flatMap((a) => (a.answers || []).map((x) => String(x.question))))], user?.grade);
  const attempts = raw
    .map((a) => {
      const own = (a.answers || []).filter((x) => valid.has(String(x.question)));
      return {
        _id: a._id,
        kind: a.kind,
        title: a.source?.title || "",
        subjectId: a.source?.subject ? String(a.source.subject) : null,
        createdAt: a.createdAt,
        ids: own.map((x) => String(x.question)),
        totalQuestions: own.length,
        score: own.filter((x) => x.correct).length,
      };
    })
    .filter((a) => a.totalQuestions > 0);
  return { attempts, user };
}

// Mốc bắt đầu của khoảng thời gian: "all" = ngày làm bài đầu tiên, "30"/"7" = số ngày gần nhất (kể cả hôm nay).
function rangeStartKey(range, firstKey) {
  return range === "all" ? firstKey : recentDayKeys(Number(range))[0];
}

// Trang Lịch sử làm bài: một danh sách chung (luyện tập + kiểm tra), lọc theo môn, loại bài, khoảng thời gian, chia trang.
// Số tổng (summary) tính trên TOÀN BỘ các lượt khớp bộ lọc, không chỉ trang đang xem, và dùng cùng cách đếm với Thống kê.
const KINDS = new Set(["all", "practice", "test"]);
async function history(studentId, { subject = "", kind = "all", range = "all", page = 1, limit = 20 } = {}) {
  if (!RANGES.has(range)) range = "all";
  if (!KINDS.has(kind)) kind = "all";
  limit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 50);
  page = Math.max(parseInt(page, 10) || 1, 1);

  const { attempts: all } = await validAttempts(studentId, subject);
  const todayKey = vnDayKey(new Date());
  const startOf = (list) => list.reduce((min, a) => { const k = vnDayKey(a.createdAt); return !min || k < min ? k : min; }, null);
  const inRange = range === "all" ? all : all.filter((a) => vnDayKey(a.createdAt) >= rangeStartKey(range, null));
  const counts = { all: inRange.length, practice: inRange.filter((a) => a.kind === "practice").length, test: inRange.filter((a) => a.kind === "test").length };
  const list = (kind === "all" ? inRange : inRange.filter((a) => a.kind === kind)).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const questions = list.reduce((n, a) => n + a.totalQuestions, 0);
  const correct = list.reduce((n, a) => n + a.score, 0);
  const firstKey = startOf(kind === "all" ? all : all.filter((a) => a.kind === kind));
  const summary = {
    attempts: list.length,
    questions, // tổng lượt trả lời, cùng cách đếm với Thống kê
    correct,
    accuracy: questions ? percentOf(correct, questions) : null,
    period: { range, from: range === "all" ? firstKey : rangeStartKey(range, null), to: todayKey },
  };

  const pages = Math.max(Math.ceil(list.length / limit), 1);
  if (page > pages) page = pages;
  const slice = list.slice((page - 1) * limit, page * limit);
  const subjects = await Subject.find({ _id: { $in: [...new Set(slice.map((a) => a.subjectId).filter(Boolean))] } }).select("name slug").lean();
  const subjectById = new Map(subjects.map((s) => [String(s._id), s]));
  const items = slice.map((a) => ({
    _id: a._id,
    kind: a.kind,
    title: a.title,
    subject: a.subjectId ? subjectById.get(a.subjectId) || null : null,
    createdAt: a.createdAt,
    score: a.score,
    totalQuestions: a.totalQuestions,
  }));
  return { items, page, pages, total: list.length, counts, summary };
}

// Trang Thống kê: số câu, % đúng, chuỗi ngày, câu đã nhớ, so sánh tuần này với tuần trước, theo môn, 14 ngày.
// `subject` (tuỳ chọn): chỉ tính một môn. Cả trang dùng chung một cách đếm: lượt trả lời của các câu còn hợp lệ.
// `range`: khoảng thời gian cho các số tổng ("all" = từ lần làm bài đầu tiên đến nay, "30", "7" = số ngày gần nhất).
// Chuỗi ngày, câu cần ôn (tình trạng hiện tại), so sánh 7 ngày và biểu đồ 14 ngày không phụ thuộc `range`.
const RANGES = new Set(["all", "30", "7"]);
async function stats(studentId, subject = "", range = "all") {
  if (!RANGES.has(range)) range = "all";
  // Chuỗi ngày hỏi cùng lúc với các truy vấn còn lại, khỏi đợi nhau từng cái một.
  const [{ attempts: allAttempts, user }, streak, review] = await Promise.all([validAttempts(studentId, subject), computeStreak(studentId), reviewState(studentId)]);
  // Mốc thời gian của các số tổng
  const todayKey = vnDayKey(new Date());
  const firstKey = allAttempts.reduce((min, a) => { const k = vnDayKey(a.createdAt); return !min || k < min ? k : min; }, null);
  const fromKey = rangeStartKey(range, firstKey);
  const attempts = range === "all" ? allAttempts : allAttempts.filter((a) => vnDayKey(a.createdAt) >= fromKey);
  const distinct = new Set(attempts.flatMap((a) => a.ids));
  const distinctAll = new Set(allAttempts.flatMap((a) => a.ids));
  const all = tally(attempts);
  // Câu cần ôn / đã ôn xong là tình trạng hiện tại: tính trên mọi câu em từng làm trong phạm vi môn đang xem, không theo khoảng thời gian
  const inScope = (id) => distinctAll.has(String(id));
  const dueIds = [...review.dueIds].filter(inScope);
  const masteredIds = [...review.masteredIds].filter(inScope);

  const bySubjectAgg = new Map();
  for (const a of attempts) {
    const sid = a.subjectId;
    if (!sid) continue;
    const entry = bySubjectAgg.get(sid) || { count: 0, correct: 0, total: 0 };
    entry.count += 1;
    entry.correct += a.score;
    entry.total += a.totalQuestions;
    bySubjectAgg.set(sid, entry);
  }
  const subjects = await Subject.find({ _id: { $in: [...bySubjectAgg.keys()] } });
  const subjectNameById = new Map(subjects.map((s) => [String(s._id), s.name]));
  const bySubject = [...bySubjectAgg.entries()].map(([sid, v]) => ({ subject: subjectNameById.get(sid) || "Khác", count: v.count, questions: v.total, avgPercent: percentOf(v.correct, v.total) }));

  const attemptsByDay = new Map(); // theo ngày, không phụ thuộc khoảng thời gian (dùng cho 7 ngày so sánh, biểu đồ 14 ngày, "hôm nay")
  for (const a of allAttempts) {
    const key = vnDayKey(a.createdAt);
    attemptsByDay.set(key, [...(attemptsByDay.get(key) || []), a]);
  }
  const dayKeys = recentDayKeys();
  const byDate = dayKeys.map((date) => {
    const dayAttempts = attemptsByDay.get(date) || [];
    return { date, attempts: dayAttempts.length, questions: dayAttempts.reduce((n, a) => n + a.totalQuestions, 0), avgPercent: percentOf(dayAttempts.reduce((n, a) => n + a.score, 0), dayAttempts.reduce((n, a) => n + a.totalQuestions, 0)) };
  });

  // Tuần này (7 ngày gần nhất) so với tuần trước đó
  const weekOf = (keys) => {
    const list = keys.flatMap((k) => attemptsByDay.get(k) || []);
    return { ...tally(list), activeDays: keys.filter((k) => attemptsByDay.has(k)).length };
  };
  const thisWeek = weekOf(dayKeys.slice(RECENT_DAYS - 7));
  const lastWeek = weekOf(dayKeys.slice(0, RECENT_DAYS - 7));
  const week = {
    thisWeek,
    lastWeek,
    // So sánh chỉ có nghĩa khi cả hai tuần đều có bài làm
    accuracyDelta: thisWeek.questions > 0 && lastWeek.questions > 0 ? thisWeek.accuracy - lastWeek.accuracy : null,
    questionsDelta: thisWeek.questions - lastWeek.questions,
  };

  return {
    period: { range, from: fromKey, to: todayKey, firstDate: firstKey },
    totalAttempts: all.attempts,
    questions: all.questions, // tổng lượt trả lời (làm lại tính nhiều lần)
    distinctQuestions: distinct.size, // số câu khác nhau đã làm
    correct: all.correct,
    accuracy: all.accuracy ?? 0,
    avgPercent: all.accuracy ?? 0, // tên cũ, giữ cho tương thích
    streak,
    doneToday: attemptsByDay.has(dayKeys[dayKeys.length - 1]),
    mastered: masteredIds.length,
    needReview: dueIds.length,
    everWrong: masteredIds.length + dueIds.length, // số câu từng sai (đã nhớ chắc + còn cần ôn)
    week,
    bySubject,
    byDate,
  };
}

// Việc nên làm tiếp theo, do code chọn: ôn bài còn nhiều câu chưa nhớ nhất, hoặc làm kiểm tra.
function nextAction(data) {
  if (!data.totalAnswered) return { type: "learn", label: "Bắt đầu học bài đầu tiên", to: "/" };
  const top = data.lessons.find((g) => g.wrong > 0);
  if (top) return { type: "review", label: `Ôn ${Math.min(SESSION_SIZE, top.wrong)} câu bài "${top.title}"`, lesson: top.lesson, count: top.wrong };
  return { type: "test", label: "Thử sức với một bài kiểm tra", to: "/kiem-tra" };
}

// Lỗi sai (luyện tập + kiểm tra) gom theo bài/chủ đề, tính theo mức đã nhớ chắc (đã làm đúng lại sau lần sai cuối).
async function myWeakKnowledge(studentId, subject) {
  const [attempts, testAttempts, user, review] = await Promise.all([
    Attempt.find({ student: studentId }).select("answers").lean(),
    TestAttempt.find({ student: studentId }).select("answers").lean(),
    User.findById(studentId).select("grade").lean(),
    reviewState(studentId),
  ]);
  const data = await weakKnowledge([...attempts, ...testAttempts], { subject, grade: user?.grade, review });
  return { ...data, action: nextAction(data) };
}

module.exports = { myHistory, history, stats, myWeakKnowledge };
