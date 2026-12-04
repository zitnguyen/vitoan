// ============================================================================
// BẢNG XẾP HẠNG HỌC TẬP & SỐ LIỆU CÔNG KHAI TRANG CHỦ
// Điểm học tập = cộng điểm CAO NHẤT của mỗi bài / bộ luyện tập (làm lại không cộng dồn).
// ============================================================================
const User = require("../models/User");
const Attempt = require("../models/Attempt");
const Question = require("../models/Question");
const Lesson = require("../models/Lesson");
const Grade = require("../models/Grade");

const PUBLIC_TOP = 10;
const PUBLIC_AVATAR = /^(https:\/\/api\.dicebear\.com\/|owl:[0-7]$)/; // trang công khai chỉ hiện avatar hệ thống, không lộ ảnh tự tải lên

// Điểm của học sinh một lớp; semester = 1/2, hoặc null = cả năm.
async function computeGradeScores(gradeId, semester) {
  const students = await User.find({ grade: gradeId, role: "Student", isActive: true }).select("fullName username avatarUrl equippedFrame equippedTitle nameColor vipUntil");
  const attempts = await Attempt.find({ student: { $in: students.map((s) => s._id) } })
    .select("student score lesson practiceSet")
    .populate({ path: "lesson", select: "chapter", populate: { path: "chapter", select: "semester" } });

  const bestBySet = new Map(); // "studentId|bài hoặc bộ" -> điểm cao nhất
  for (const a of attempts) {
    const sem = a.lesson?.chapter?.semester || 1;
    if (semester && sem !== semester) continue;
    const key = `${a.student}|${a.practiceSet || `lesson:${a.lesson?._id}`}`;
    bestBySet.set(key, Math.max(bestBySet.get(key) || 0, a.score));
  }
  const scoreByStudent = new Map();
  const setsByStudent = new Map();
  for (const [key, best] of bestBySet) {
    const sid = key.split("|")[0];
    scoreByStudent.set(sid, (scoreByStudent.get(sid) || 0) + best);
    setsByStudent.set(sid, (setsByStudent.get(sid) || 0) + 1);
  }
  return { students, scoreByStudent, setsByStudent };
}

// Đánh số hạng: bằng điểm thì cùng hạng (1, 2, 2, 4...).
function assignRanks(rows) {
  rows.forEach((r, i) => {
    r.rank = i > 0 && r.score === rows[i - 1].score ? rows[i - 1].rank : i + 1;
  });
  return rows;
}

// Bảng xếp hạng lớp của học sinh theo học kỳ.
async function classLeaderboard(user, semesterInput) {
  if (!user.grade) return [];
  const semester = Number(semesterInput) || 1;
  const { students, scoreByStudent, setsByStudent } = await computeGradeScores(user.grade, semester);
  const rows = students
    .map((s) => ({
      _id: s._id,
      fullName: s.fullName,
      username: s.username,
      avatarUrl: s.avatarUrl,
      equippedFrame: s.equippedFrame,
      equippedTitle: s.equippedTitle,
      nameColor: s.nameColor,
      vipUntil: s.vipUntil,
      score: scoreByStudent.get(String(s._id)) || 0,
      sets: setsByStudent.get(String(s._id)) || 0,
      isMe: String(s._id) === String(user._id),
    }))
    .sort((a, b) => b.score - a.score || a.fullName.localeCompare(b.fullName, "vi"));
  return assignRanks(rows);
}

// Tên rút gọn cho trang công khai: "Nguyễn Minh An" → "An N."
function publicName(fullName = "") {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] || "Bạn nhỏ";
  return `${parts[parts.length - 1]} ${parts[0][0].toUpperCase()}.`;
}

// Bảng vàng trang chủ (không cần đăng nhập): top 10 cả năm của một lớp.
async function publicLeaderboard(gradeId) {
  if (!gradeId || !/^[0-9a-f]{24}$/i.test(gradeId)) return [];
  const { students, scoreByStudent } = await computeGradeScores(gradeId, null);
  const rows = students
    .map((s) => ({ name: publicName(s.fullName), avatarUrl: PUBLIC_AVATAR.test(s.avatarUrl || "") ? s.avatarUrl : "", score: scoreByStudent.get(String(s._id)) || 0 }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "vi"))
    .slice(0, PUBLIC_TOP);
  return assignRanks(rows);
}

// Số liệu thật cho trang chủ.
async function publicStats() {
  const [questions, lessons, grades, students, attempts] = await Promise.all([
    Question.countDocuments(),
    Lesson.countDocuments(),
    Grade.countDocuments(),
    User.countDocuments({ role: "Student", isActive: true }),
    Attempt.countDocuments(),
  ]);
  return { questions, lessons, grades, students, attempts };
}

module.exports = { classLeaderboard, publicLeaderboard, publicStats };
