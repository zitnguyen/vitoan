// ============================================================================
// BÁO CÁO HỌC TẬP cho giáo viên: cả lớp và từng học sinh.
// ============================================================================
const User = require("../models/User");
const Attempt = require("../models/Attempt");
const TestAttempt = require("../models/TestAttempt");
const Lesson = require("../models/Lesson");
const { notFound } = require("../utils/httpError");
const { PASS_PERCENT } = require("./learningService");
const { weakKnowledge } = require("./analysisService");

const WEAK_MIN_ANSWERS = 20; // bài cần ít nhất 20 lượt trả lời mới đủ để đánh giá
const WEAK_WRONG_PERCENT = 30; // sai từ 30% trở lên = bài yếu
const WEAK_LESSONS_TOP = 8;

// Báo cáo lớp: mỗi học sinh (số lượt, % đúng, số bài đạt, lần hoạt động cuối) + các bài cả lớp hay sai.
async function classReport({ grade }) {
  const userFilter = { role: "Student", isTest: { $ne: true } };
  if (grade) userFilter.grade = grade;
  const students = await User.find(userFilter).select("fullName username grade createdAt").populate("grade", "name").lean();
  const ids = students.map((s) => s._id);

  const [perStudent, bestPerLesson, tests, weakRows] = await Promise.all([
    Attempt.aggregate([
      { $match: { student: { $in: ids } } },
      {
        $group: {
          _id: "$student",
          attempts: { $sum: 1 },
          score: { $sum: "$score" },
          total: { $sum: "$totalQuestions" },
          lastActiveAt: { $max: "$createdAt" },
        },
      },
    ]),
    Attempt.aggregate([
      { $match: { student: { $in: ids }, totalQuestions: { $gt: 0 } } },
      { $group: { _id: { student: "$student", lesson: "$lesson" }, best: { $max: { $divide: ["$score", "$totalQuestions"] } } } },
      { $match: { best: { $gte: PASS_PERCENT / 100 } } },
      { $group: { _id: "$_id.student", passed: { $sum: 1 } } },
    ]),
    TestAttempt.aggregate([{ $match: { student: { $in: ids } } }, { $group: { _id: "$student", n: { $sum: 1 }, last: { $max: "$createdAt" } } }]),
    Attempt.aggregate([
      { $match: { student: { $in: ids } } },
      { $group: { _id: "$lesson", score: { $sum: "$score" }, total: { $sum: "$totalQuestions" }, students: { $addToSet: "$student" } } },
      { $match: { total: { $gte: WEAK_MIN_ANSWERS } } },
    ]),
  ]);

  const stat = new Map(perStudent.map((r) => [String(r._id), r]));
  const passed = new Map(bestPerLesson.map((r) => [String(r._id), r.passed]));
  const testMap = new Map(tests.map((r) => [String(r._id), r]));
  const rows = students
    .map((s) => {
      const st = stat.get(String(s._id));
      const t = testMap.get(String(s._id));
      const last = [st?.lastActiveAt, t?.last].filter(Boolean).sort((a, b) => b - a)[0] || null;
      return {
        id: s._id,
        fullName: s.fullName,
        username: s.username,
        grade: s.grade?.name || "",
        attempts: st?.attempts || 0,
        testAttempts: t?.n || 0,
        avgPercent: st?.total ? Math.round((st.score / st.total) * 100) : null,
        lessonsPassed: passed.get(String(s._id)) || 0,
        lastActiveAt: last,
      };
    })
    .sort((a, b) => (b.lastActiveAt ? +new Date(b.lastActiveAt) : 0) - (a.lastActiveAt ? +new Date(a.lastActiveAt) : 0));

  const lessons = await Lesson.find({ _id: { $in: weakRows.map((r) => r._id) } })
    .select("title grade subject")
    .populate("subject", "name")
    .populate("grade", "name")
    .lean();
  const lessonMap = new Map(lessons.map((l) => [String(l._id), l]));
  const weakLessons = weakRows
    .map((r) => ({
      lesson: r._id,
      title: lessonMap.get(String(r._id))?.title || "",
      context: [lessonMap.get(String(r._id))?.grade?.name, lessonMap.get(String(r._id))?.subject?.name].filter(Boolean).join(" · "),
      students: r.students.length,
      answered: r.total,
      wrongPercent: Math.round((1 - r.score / r.total) * 100),
    }))
    .filter((r) => r.wrongPercent >= WEAK_WRONG_PERCENT)
    .sort((a, b) => b.wrongPercent - a.wrongPercent)
    .slice(0, WEAK_LESSONS_TOP);

  return { students: rows, weakLessons };
}

// Báo cáo một học sinh: % đúng, nhận xét, bài yếu, câu hay sai.
async function studentReport(studentId) {
  const student = await User.findOne({ _id: studentId, role: "Student" }).select("fullName username grade").populate("grade", "name");
  if (!student) throw notFound("Không tìm thấy học sinh");
  const [attempts, testAttempts] = await Promise.all([
    Attempt.find({ student: student._id }).select("answers").lean(),
    TestAttempt.find({ student: student._id }).select("answers").lean(),
  ]);
  const weak = await weakKnowledge([...attempts, ...testAttempts], {});
  return {
    student: { id: student._id, fullName: student.fullName, username: student.username, grade: student.grade?.name || "" },
    totalAnswered: weak.totalAnswered,
    correctPercent: weak.correctPercent,
    remarks: weak.remarks,
    weakLessons: weak.lessons.filter((g) => g.wrong > 0).slice(0, 6),
    frequentWrongQuestions: weak.frequentWrongQuestions.slice(0, 5),
  };
}

module.exports = { classReport, studentReport };
