const Grade = require("../models/Grade");
const { forbidden, notFound } = require("./httpError");
const { isStaff } = require("./rbac");

// Học sinh chỉ mở được nội dung của lớp mình đã chọn, và lớp đó phải đang hiển thị.
// Khách và nhân sự quản trị không bị ràng buộc ở đây.
async function assertStudentGrade(user, gradeId, message = "Bài học này không thuộc lớp em đã chọn") {
  if (user?.role !== "Student") return;
  const mine = user.grade?._id || user.grade;
  if (mine && String(gradeId) !== String(mine)) throw forbidden(message);
  if (await Grade.exists({ _id: gradeId, isPublished: false })) throw forbidden("Lớp này đang tạm ẩn");
}

// Bài đang ẩn (nháp): chỉ nhân sự quản trị xem được, người khác coi như không tồn tại.
function assertLessonVisible(user, lesson) {
  if (lesson?.isPublished === false && !isStaff(user)) throw notFound("Không tìm thấy bài học");
}

module.exports = { assertStudentGrade, assertLessonVisible };
