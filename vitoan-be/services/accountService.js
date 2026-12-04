// ============================================================================
// QUẢN LÝ TÀI KHOẢN (admin/quản lý): danh sách, tạo, sửa, khoá, tick bài đã học.
// Phân quyền theo cấp: chỉ thao tác được trên chính mình hoặc tài khoản cấp thấp hơn.
// ============================================================================
const User = require("../models/User");
const Attempt = require("../models/Attempt");
const Lesson = require("../models/Lesson");
const LessonProgress = require("../models/LessonProgress");
const { escapeRegExp } = require("../utils/regex");
const { normalizePhone } = require("../utils/phone");
const { ROLE_NAMES, canAssign, canManage, assignableRoles, permissionsOf } = require("../utils/rbac");
const { badRequest, forbidden, notFound, conflict } = require("../utils/httpError");
const { lessonProgressMap } = require("./learningService");
const { EMAIL_REGEX, MIN_PASSWORD } = require("./authService");

const STATUSES = ["active", "suspended", "disabled"];
const DAILY_GOAL_MIN = 1;
const DAILY_GOAL_MAX = 10;
const NO_RIGHT = "Tài khoản này thuộc cấp ngang hoặc cao hơn bạn nên bạn không có quyền thao tác";

// Thông tin tài khoản hiện ở trang quản trị.
const toAccountView = (user) => ({
  id: user._id,
  fullName: user.fullName,
  username: user.username,
  email: user.email,
  phone: user.phone,
  role: user.role,
  grade: user.grade,
  status: user.status,
  isActive: user.isActive,
  createdAt: user.createdAt,
  lastLoginAt: user.lastLoginAt,
  points: user.points || 0,
  dateOfBirth: user.dateOfBirth,
  dailyGoal: user.dailyGoal,
  vipUntil: user.vipUntil,
  isTest: !!user.isTest,
});

// Được thao tác nếu là chính mình hoặc tài khoản cấp thấp hơn mình.
function assertCanAccess(actor, target) {
  if (String(actor._id) !== String(target._id) && !canManage(actor, target)) throw forbidden(NO_RIGHT);
}

const myRoles = (actor) => ({ assignable: assignableRoles(actor), permissions: permissionsOf(actor) });

// Danh sách học sinh kèm số lượt làm bài và % điểm trung bình.
async function listStudents() {
  const students = await User.find({ role: "Student" }).populate("grade", "name").sort({ createdAt: -1 });
  const stats = await Attempt.aggregate([{ $group: { _id: "$student", attemptCount: { $sum: 1 }, avgScore: { $avg: "$score" }, avgTotal: { $avg: "$totalQuestions" } } }]);
  const statsMap = new Map(stats.map((s) => [String(s._id), s]));
  return students.map((student) => {
    const stat = statsMap.get(String(student._id));
    return {
      id: student._id,
      fullName: student.fullName,
      username: student.username,
      grade: student.grade,
      createdAt: student.createdAt,
      attemptCount: stat?.attemptCount || 0,
      avgScorePercent: stat && stat.avgTotal ? Math.round((stat.avgScore / stat.avgTotal) * 100) : null,
    };
  });
}

// Danh sách tài khoản người xem được quản lý (+ chính mình), có lọc.
async function listAccounts(actor, query) {
  const visibleRoles = ROLE_NAMES.filter((r) => canManage(actor, r));
  const filter = { $or: [{ role: { $in: visibleRoles } }, { _id: actor._id }] };
  if (query.role) filter.role = query.role;
  if (query.grade) filter.grade = query.grade;
  if (query.status) filter.status = query.status;
  if (query.search) {
    const regex = new RegExp(escapeRegExp(query.search.trim()), "i");
    filter.$and = [{ $or: [{ fullName: regex }, { email: regex }, { username: regex }, { phone: regex }] }];
  }
  return (await User.find(filter).populate("grade", "name").sort({ createdAt: -1 })).map(toAccountView);
}

async function getAccount(actor, id) {
  const user = await User.findById(id).populate("grade", "name");
  if (!user) throw notFound("Không tìm thấy tài khoản");
  assertCanAccess(actor, user);
  return toAccountView(user);
}

const usernameBase = (fullName) =>
  (fullName || "user").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "").slice(0, 20) || "user";

// Tạo tài khoản (đã kích hoạt sẵn); chỉ được tạo vai trò mình có quyền gán.
async function createAccount(actor, body) {
  const fullName = (body.fullName || "").trim();
  const email = (body.email || "").trim().toLowerCase();
  const password = body.password || "";
  const role = body.role || "Student";
  if (!canAssign(actor, role)) throw forbidden("Bạn không có quyền tạo tài khoản với vai trò này");
  const phoneInput = (body.phone || "").trim();
  const phone = phoneInput ? normalizePhone(phoneInput) : null;

  if (!fullName || !password) throw badRequest("Thiếu họ tên hoặc mật khẩu");
  if (password.length < MIN_PASSWORD) throw badRequest("Mật khẩu phải có ít nhất 6 ký tự");
  if (email && !EMAIL_REGEX.test(email)) throw badRequest("Email không đúng định dạng");
  if (phoneInput && !phone) throw badRequest("Số điện thoại không đúng định dạng");
  if (phone && (await User.findOne({ phone, phoneVerified: true }))) throw conflict("Số điện thoại đã được sử dụng");

  let username = (body.username || "").trim().toLowerCase();
  if (!username) {
    const base = usernameBase(fullName);
    username = base;
    let suffix = 0;
    while (await User.findOne({ username })) username = `${base}${++suffix}`;
  } else if (await User.findOne({ username })) {
    throw conflict("Tên đăng nhập đã tồn tại");
  }
  if (email && (await User.findOne({ email }))) throw conflict("Email đã được sử dụng");

  const user = await User.create({
    fullName,
    username,
    email: email || undefined,
    password,
    phone: phone || undefined,
    phoneVerified: !!phone,
    role,
    grade: role === "Student" ? body.grade || undefined : undefined,
    isActive: true,
    status: "active",
  });
  await user.populate("grade", "name");
  return toAccountView(user);
}

// Ngày từ chuỗi, rỗng → bỏ; sai định dạng → lỗi.
function parseDate(value, message) {
  const d = value ? new Date(value) : undefined;
  if (d && Number.isNaN(d.getTime())) throw badRequest(message);
  return d;
}

// Sửa tài khoản: thông tin, vai trò, đặt lại mật khẩu, điểm, ngày sinh, mục tiêu, VIP, tài khoản test.
async function updateAccount(actor, id, body) {
  const user = await User.findById(id);
  if (!user) throw notFound("Không tìm thấy tài khoản");
  assertCanAccess(actor, user);
  const isSelf = String(user._id) === String(actor._id);

  const fullName = (body.fullName || "").trim();
  const email = (body.email || "").trim().toLowerCase();
  if (!fullName) throw badRequest("Vui lòng nhập họ và tên");
  if (email && !EMAIL_REGEX.test(email)) throw badRequest("Email không đúng định dạng");
  if (email && email !== user.email && (await User.findOne({ email }))) throw conflict("Email đã được sử dụng");
  user.fullName = fullName;
  if (email) user.email = email;

  const phoneInput = (body.phone || "").trim();
  const phone = phoneInput ? normalizePhone(phoneInput) : null;
  if (phoneInput && !phone) throw badRequest("Số điện thoại không đúng định dạng");
  if (phone && phone !== user.phone && (await User.findOne({ phone, phoneVerified: true, _id: { $ne: user._id } }))) throw conflict("Số điện thoại đã được sử dụng");
  if (phone !== (user.phone || null)) user.phoneVerified = !!phone;
  user.phone = phone || undefined;

  if (body.role && body.role !== user.role) {
    if (isSelf) throw badRequest("Không thể tự đổi vai trò của chính mình");
    if (!canAssign(actor, body.role)) throw forbidden("Bạn không có quyền gán vai trò này"); // phải có quyền với cả vai trò mới
    user.role = body.role;
  }
  const newPassword = body.password || ""; // để trống = giữ nguyên
  if (newPassword) {
    if (newPassword.length < MIN_PASSWORD) throw badRequest("Mật khẩu mới phải có ít nhất 6 ký tự");
    user.password = newPassword;
  }
  user.grade = user.role === "Student" ? body.grade || undefined : undefined;

  if (user.role === "Student") {
    if (body.points !== undefined && body.points !== "") {
      const points = Number(body.points);
      if (!Number.isInteger(points) || points < 0) throw badRequest("Điểm phải là số nguyên không âm");
      user.points = points;
    }
    const { dateOfBirth, dailyGoal, vipUntil, isTest } = body;
    if (dateOfBirth !== undefined) user.dateOfBirth = parseDate(dateOfBirth, "Ngày sinh không hợp lệ");
    if (vipUntil !== undefined) user.vipUntil = parseDate(vipUntil, "Ngày hết hạn VIP không hợp lệ");
    if (dailyGoal !== undefined && dailyGoal !== "") {
      const g = Number(dailyGoal);
      if (!Number.isInteger(g) || g < DAILY_GOAL_MIN || g > DAILY_GOAL_MAX) throw badRequest("Mục tiêu mỗi ngày phải từ 1 đến 10 bài");
      user.dailyGoal = g;
    }
    if (typeof isTest === "boolean") user.isTest = isTest;
  }
  await user.save();
  await user.populate("grade", "name");
  return toAccountView(user);
}

// Khoá / mở khoá / vô hiệu hoá (không tự khoá chính mình).
async function updateStatus(actor, id, status) {
  if (!STATUSES.includes(status)) throw badRequest("Trạng thái không hợp lệ");
  if (String(id) === String(actor._id) && status !== "active") throw badRequest("Không thể tự khóa tài khoản của chính mình");
  const target = await User.findById(id).select("role");
  if (!target) throw notFound("Không tìm thấy tài khoản");
  if (!canManage(actor, target)) throw forbidden(NO_RIGHT);
  return toAccountView(await User.findByIdAndUpdate(id, { status }, { returnDocument: "after" }).populate("grade", "name"));
}

async function findStudent(id) {
  const student = await User.findById(id).select("role grade");
  if (!student || student.role !== "Student") throw notFound("Không tìm thấy học sinh");
  return student;
}

// Danh sách bài của lớp học sinh kèm đã học xong chưa / admin đã tick chưa.
async function listLessonProgress(studentId) {
  const student = await findStudent(studentId);
  if (!student.grade) return [];
  const lessons = await Lesson.find({ grade: student.grade, isPublished: true }).populate("chapter", "title order semester").populate("subject", "name").sort({ order: 1 }).lean();
  const lessonIds = lessons.map((l) => l._id);
  const [map, forced] = await Promise.all([
    lessonProgressMap(student._id, lessonIds),
    LessonProgress.find({ student: student._id, lesson: { $in: lessonIds }, adminCompleted: true }).select("lesson").lean(),
  ]);
  const forcedSet = new Set(forced.map((f) => String(f.lesson)));
  return lessons.map((l) => ({
    _id: l._id,
    title: l.title,
    order: l.order,
    subject: l.subject?.name || "",
    chapterId: l.chapter?._id || null,
    chapterTitle: l.chapter?.title || "Chưa phân chương",
    chapterOrder: l.chapter?.order ?? 0,
    semester: l.chapter?.semester || 1,
    completed: !!map.get(String(l._id))?.passed,
    attempts: map.get(String(l._id))?.attempts || 0,
    adminCompleted: forcedSet.has(String(l._id)),
  }));
}

// Admin tick / bỏ tick "đã học" cho nhiều bài (chỉ bài đúng lớp học sinh).
async function setLessonProgress(studentId, { lessonIds, completed }) {
  const student = await findStudent(studentId);
  const ids = Array.isArray(lessonIds) ? lessonIds : [];
  if (!ids.length || typeof completed !== "boolean") throw badRequest("Thiếu danh sách bài học hoặc trạng thái");
  const valid = await Lesson.find({ _id: { $in: ids }, grade: student.grade }).distinct("_id");
  if (completed) {
    await LessonProgress.bulkWrite(valid.map((lesson) => ({ updateOne: { filter: { student: student._id, lesson }, update: { $set: { adminCompleted: true } }, upsert: true } })));
  } else {
    await LessonProgress.updateMany({ student: student._id, lesson: { $in: valid } }, { $set: { adminCompleted: false } });
  }
  return { updated: valid.length };
}

module.exports = { myRoles, listStudents, listAccounts, getAccount, createAccount, updateAccount, updateStatus, listLessonProgress, setLessonProgress };
