// ============================================================================
// ĐỀ KIỂM TRA: danh sách, mở đề (có khoá theo tiến độ học), quản trị đề.
// ============================================================================
const Test = require("../models/Test");
const TestAttempt = require("../models/TestAttempt");
const Lesson = require("../models/Lesson");
const Question = require("../models/Question");
const User = require("../models/User");
const { escapeRegExp } = require("../utils/regex");
const { isStaff } = require("../utils/rbac");
const { forbidden, notFound, HttpError } = require("../utils/httpError");
const { lessonProgressMap } = require("./learningService");
const { stripQuestion } = require("./questionService"); // bỏ đáp án trước khi gửi đề cho học sinh

const REQUIRED_RATIO = 0.7; // đề giữa kỳ / cuối kỳ cần học xong 70% số bài; đề chủ đề cần 100%

// Các bài học mà đề hỏi tới = bài chứa các câu hỏi của đề.
async function learningScope(test) {
  const lessonIds = await Question.find({
    _id: { $in: test.questions || [] },
  }).distinct("lesson");
  return Lesson.find({ _id: { $in: lessonIds }, isPublished: true }).select(
    "_id title",
  );
}

// Học sinh đã học đủ bài để làm đề chưa (locked = chưa đủ).
async function learningStatus(test, studentId, cache = new Map()) {
  const key = String(test._id);
  let lessons = cache.get(key);
  if (!lessons) {
    lessons = await learningScope(test);
    cache.set(key, lessons);
  }
  const progress = await lessonProgressMap(
    studentId,
    lessons.map((l) => l._id),
  );
  const missing = lessons.filter((l) => !progress.get(String(l._id))?.passed);
  const total = lessons.length;
  const required =
    test.testType === "topic" ? total : Math.ceil(total * REQUIRED_RATIO);
  const learned = total - missing.length;
  return {
    totalLessons: total,
    requiredLessons: required,
    learnedLessons: learned,
    locked: learned < required,
    missing: missing.map((l) => ({ _id: l._id, title: l.title })),
  };
}

// Em đã từng làm đề này thì đề không bị khoá lại nữa (khoá chỉ chặn lần đầu).
async function hasAttempted(testId, studentId) {
  return !!(await TestAttempt.exists({ test: testId, student: studentId }));
}

// Trạng thái học của cả danh sách đề: chỉ 3 truy vấn, thay vì vài truy vấn cho từng đề.
async function learningStatusMany(tests, studentId) {
  const allQuestionIds = [...new Set(tests.flatMap((t) => (t.questions || []).map(String)))];
  const qRows = await Question.find({ _id: { $in: allQuestionIds } }).select("lesson").lean();
  const lessonOfQuestion = new Map(qRows.filter((q) => q.lesson).map((q) => [String(q._id), String(q.lesson)]));
  const allLessonIds = [...new Set(lessonOfQuestion.values())];
  const [lessons, progress] = await Promise.all([
    Lesson.find({ _id: { $in: allLessonIds }, isPublished: true }).select("_id title order").lean(),
    lessonProgressMap(studentId, allLessonIds),
  ]);
  const lessonById = new Map(lessons.map((l) => [String(l._id), l]));
  const result = new Map();
  for (const test of tests) {
    const ids = [...new Set((test.questions || []).map((q) => lessonOfQuestion.get(String(q))).filter((id) => id && lessonById.has(id)))];
    const missing = ids.filter((id) => !progress.get(id)?.passed);
    missing.sort((a, b) => (lessonById.get(a).order ?? 0) - (lessonById.get(b).order ?? 0)); // bài đầu tiên còn thiếu
    const total = ids.length;
    const required = test.testType === "topic" ? total : Math.ceil(total * REQUIRED_RATIO);
    const learned = total - missing.length;
    result.set(String(test._id), {
      totalLessons: total,
      requiredLessons: required,
      learnedLessons: learned,
      locked: learned < required,
      nextLessonId: missing[0] || null,
    });
  }
  return result;
}

// Bộ lọc danh sách đề từ query.
function listFilter(query, admin) {
  const filter = {};
  for (const k of ["testType", "subject", "grade", "chapter", "level"])
    if (query[k]) filter[k] = query[k];
  if (query.semester) filter.semester = Number(query.semester);
  if (query.search)
    filter.title = new RegExp(escapeRegExp(query.search.trim()), "i");
  if (!admin) filter.isActive = true;
  else if (query.status === "draft") filter.isActive = false;
  else if (query.status === "published") filter.isActive = true;
  return filter;
}

// Danh sách đề; học sinh kèm lượt làm gần nhất, điểm cao nhất, trạng thái khoá; admin kèm thống kê.
async function listTests(user, query) {
  const admin = isStaff(user);
  const tests = await Test.find(listFilter(query, admin))
    .populate("subject", "name slug")
    .populate("grade", "name slug order")
    .populate("chapter", "title order semester")
    .sort({ createdAt: -1 });
  const testIds = tests.map((t) => t._id);

  // Lượt làm của chính người xem
  const lastAttemptByTest = new Map();
  const statsByTest = new Map();
  if (user) {
    const attempts = await TestAttempt.find({
      student: user._id,
      test: { $in: testIds },
    })
      .select("test score totalQuestions createdAt")
      .sort({ createdAt: -1 });
    for (const attempt of attempts) {
      const key = String(attempt.test);
      if (!lastAttemptByTest.has(key)) lastAttemptByTest.set(key, attempt);
      const st = statsByTest.get(key) || { attemptCount: 0, bestScore: 0 };
      st.attemptCount += 1;
      st.bestScore = Math.max(st.bestScore, attempt.score);
      statsByTest.set(key, st);
    }
  }

  // Thống kê cho admin (bỏ tài khoản test)
  const adminStats = new Map();
  if (admin) {
    const testers = await User.find({ isTest: true }).distinct("_id");
    const rows = await TestAttempt.aggregate([
      {
        $match: {
          test: { $in: testIds },
          student: { $nin: testers },
          totalQuestions: { $gt: 0 },
        },
      },
      {
        $group: {
          _id: "$test",
          n: { $sum: 1 },
          avg: { $avg: { $divide: ["$score", "$totalQuestions"] } },
        },
      },
    ]);
    for (const r of rows)
      adminStats.set(String(r._id), {
        attempts: r.n,
        avgPercent: Math.round(r.avg * 100),
      });
  }

  // Trạng thái khoá cho học sinh
  const statusByTest = new Map();
  if (user && user.role === "Student") {
    for (const [k, v] of await learningStatusMany(tests, user._id)) statusByTest.set(k, v);
  }

  return tests.map((t) => {
    const key = String(t._id);
    const obj = t.toObject();
    obj.questionCount = obj.questions.length;
    delete obj.questions;
    const last = lastAttemptByTest.get(key);
    obj.lastAttempt = last
      ? {
          _id: last._id,
          score: last.score,
          totalQuestions: last.totalQuestions,
          createdAt: last.createdAt,
        }
      : null;
    if (admin)
      obj.adminStats = adminStats.get(key) || { attempts: 0, avgPercent: null };
    const st = statsByTest.get(key);
    obj.attemptCount = st?.attemptCount || 0;
    obj.bestScore = st?.bestScore ?? null;
    const ls = statusByTest.get(key);
    if (ls)
      Object.assign(obj, {
        totalLessons: ls.totalLessons,
        requiredLessons: ls.requiredLessons,
        learnedLessons: ls.learnedLessons,
        locked: ls.locked && !obj.attemptCount, // đã làm rồi thì không khoá lại
        nextLessonId: ls.nextLessonId,
      });
    return obj;
  });
}

// Mở đề: học sinh chưa học đủ thì 403 kèm danh sách bài còn thiếu; đề gửi đi không có đáp án.
async function getTest(user, testId) {
  const test = await Test.findById(testId)
    .populate("questions")
    .populate("subject", "name slug")
    .populate("grade", "name slug")
    .populate("chapter", "title");
  if (!test) throw notFound("Không tìm thấy bài kiểm tra");
  if (!user) throw new HttpError(401, "Vui lòng đăng nhập để làm bài kiểm tra");
  const admin = isStaff(user);
  if (!admin) {
    const ls = await learningStatus(test, user._id);
    if (ls.locked && !(await hasAttempted(test._id, user._id))) {
      throw forbidden(
        `Em cần học xong các bài mà đề này hỏi tới trước (mới xong ${ls.learnedLessons}/${ls.requiredLessons} bài cần thiết).`,
        {
          lock: {
            title: test.title,
            testType: test.testType,
            learned: ls.learnedLessons,
            required: ls.requiredLessons,
            total: ls.totalLessons,
            missing: ls.missing.slice(0, 30),
          },
        },
      );
    }
  }
  return {
    _id: test._id,
    title: test.title,
    testType: test.testType,
    subject: test.subject,
    grade: test.grade,
    chapter: test.chapter,
    semester: test.semester,
    level: test.level,
    timeLimitSeconds: test.timeLimitSeconds,
    questions: admin ? test.questions : test.questions.map(stripQuestion),
  };
}

// ----- Quản trị -----
const createTest = (body) => Test.create(body);

async function updateTest(id, body) {
  const test = await Test.findByIdAndUpdate(id, body, {
    returnDocument: "after",
    runValidators: true,
  });
  if (!test) throw notFound("Không tìm thấy bài kiểm tra");
  return test;
}

const removeTest = async (id) => {
  await Test.findByIdAndDelete(id);
  return null;
};

// Nhân bản đề (để soạn đề mới từ đề có sẵn): bản sao ở trạng thái Nháp.
async function duplicateTest(id) {
  const src = await Test.findById(id).lean();
  if (!src) throw notFound("Không tìm thấy bài kiểm tra");
  const { _id, createdAt, updatedAt, __v, ...rest } = src;
  return Test.create({
    ...rest,
    title: `${src.title} (bản sao)`,
    isActive: false,
  });
}

module.exports = {
  REQUIRED_RATIO,
  learningScope,
  learningStatus,
  hasAttempted,
  listTests,
  getTest,
  createTest,
  updateTest,
  removeTest,
  duplicateTest,
};
