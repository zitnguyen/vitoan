// ============================================================================
// DANH MỤC: Lớp, Môn, Chủ đề (chương).
// ============================================================================
const Grade = require("../models/Grade");
const Subject = require("../models/Subject");
const Chapter = require("../models/Chapter");
const Lesson = require("../models/Lesson");
const User = require("../models/User");
const { isStaff } = require("../utils/rbac");
const { badRequest, notFound } = require("../utils/httpError");

// Cập nhật một bản ghi, không thấy thì 404.
async function updateOr404(Model, id, body, message) {
  const doc = await Model.findByIdAndUpdate(id, body, { returnDocument: "after", runValidators: true });
  if (!doc) throw notFound(message);
  return doc;
}

// ----- Lớp -----
// Học sinh/khách chỉ thấy lớp đang mở (isPublished khác false).
const listGrades = (user) => Grade.find(isStaff(user) ? {} : { isPublished: { $ne: false } }).sort({ order: 1 });
const createGrade = (body) => Grade.create(body);
const updateGrade = (id, body) => updateOr404(Grade, id, body, "Không tìm thấy lớp");

async function removeGrade(id) {
  const used = await Chapter.countDocuments({ grade: id });
  if (used) throw badRequest(`Lớp này còn ${used} chương học, hãy xoá hoặc chuyển chương trước. Muốn ẩn khỏi học sinh thì tắt “Hiển thị”.`);
  await Grade.findByIdAndDelete(id);
  return null;
}

// ----- Môn -----
const listSubjects = () => Subject.find().sort({ name: 1 });
const createSubject = (body) => Subject.create(body);
const updateSubject = (id, body) => updateOr404(Subject, id, body, "Không tìm thấy môn học");

async function removeSubject(id) {
  const used = await Chapter.countDocuments({ subject: id });
  if (used) throw badRequest(`Môn này còn ${used} chương học, không thể xoá.`);
  await Subject.findByIdAndDelete(id);
  return null;
}

// ----- Chủ đề -----
// Danh sách chủ đề kèm số bài trong mỗi chủ đề.
async function listChapters({ grade, subject }) {
  const filter = {};
  if (grade) filter.grade = grade;
  if (subject) filter.subject = subject;
  const chapters = await Chapter.find(filter).sort({ order: 1, createdAt: 1 });
  const counts = await Lesson.aggregate([{ $match: { chapter: { $in: chapters.map((c) => c._id) } } }, { $group: { _id: "$chapter", count: { $sum: 1 } } }]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
  return chapters.map((c) => ({ ...c.toObject(), lessonCount: countMap.get(String(c._id)) || 0 }));
}

const createChapter = (body) => Chapter.create(body);
const updateChapter = (id, body) => updateOr404(Chapter, id, body, "Không tìm thấy chương");

async function removeChapter(id) {
  if ((await Lesson.countDocuments({ chapter: id })) > 0) throw badRequest("Chương còn bài học, không thể xoá");
  await Chapter.findByIdAndDelete(id);
  return null;
}

// Trang quản trị: mỗi lớp kèm số chủ đề / bài / học sinh, mỗi môn kèm số chủ đề.
async function catalogOverview() {
  const [grades, subjects, chByGrade, chBySubject, lessonByGrade, students] = await Promise.all([
    Grade.find().sort({ order: 1 }).lean(),
    Subject.find().sort({ name: 1 }).lean(),
    Chapter.aggregate([{ $group: { _id: "$grade", n: { $sum: 1 } } }]),
    Chapter.aggregate([{ $group: { _id: "$subject", n: { $sum: 1 } } }]),
    Lesson.aggregate([
      { $lookup: { from: "chapters", localField: "chapter", foreignField: "_id", as: "c" } },
      { $unwind: "$c" },
      { $group: { _id: "$c.grade", n: { $sum: 1 } } },
    ]),
    User.aggregate([{ $match: { role: "Student" } }, { $group: { _id: "$grade", n: { $sum: 1 } } }]),
  ]);
  const countMap = (arr) => new Map(arr.map((x) => [String(x._id), x.n]));
  const [cg, cs, lg, st] = [countMap(chByGrade), countMap(chBySubject), countMap(lessonByGrade), countMap(students)];
  return {
    grades: grades.map((g) => ({ ...g, chapters: cg.get(String(g._id)) || 0, lessons: lg.get(String(g._id)) || 0, students: st.get(String(g._id)) || 0 })),
    subjects: subjects.map((s) => ({ ...s, chapters: cs.get(String(s._id)) || 0 })),
  };
}

module.exports = {
  catalogOverview,
  listGrades,
  createGrade,
  updateGrade,
  removeGrade,
  listSubjects,
  createSubject,
  updateSubject,
  removeSubject,
  listChapters,
  createChapter,
  updateChapter,
  removeChapter,
};
