// ============================================================================
// HỒ SƠ CÁ NHÂN: chọn lớp, mục tiêu, thông tin, ảnh đại diện, đổi mật khẩu, xác thực số điện thoại.
// ============================================================================
const User = require("../models/User");
const Grade = require("../models/Grade");
const { normalizePhone, maskPhone } = require("../utils/phone");
const { badRequest, conflict } = require("../utils/httpError");
const { sendFailed, findValidCode, assertCanResend, issueOtp } = require("./otpService");
const { toPublicUser, EMAIL_REGEX, MIN_PASSWORD } = require("./authService");

const DAILY_GOAL_MIN = 1;
const DAILY_GOAL_MAX = 10;
const OWL_AVATAR = /^owl:[0-7]$/; // 8 kiểu cú có sẵn
const PHONE_TAKEN = "Số điện thoại đã được sử dụng";

const str = (value) => (typeof value === "string" ? value.trim() : "");
const phoneTakenByOther = (phone, userId) => User.findOne({ phone, phoneVerified: true, _id: { $ne: userId } });

// Gửi mã xác thực số điện thoại mới.
async function sendPhoneCode(user, rawPhone) {
  const phone = normalizePhone(str(rawPhone));
  if (!phone) throw badRequest("Số điện thoại không đúng định dạng");
  if (user.phone === phone && user.phoneVerified) throw badRequest("Số điện thoại này đã được xác thực rồi");
  if (await phoneTakenByOther(phone, user._id)) throw conflict(PHONE_TAKEN);
  await assertCanResend(user._id, "phone-verify");
  const otp = await issueOtp(user, "phone-verify", "phone", { target: phone });
  if (!otp.delivered) throw sendFailed();
  return { maskedTarget: maskPhone(phone), devCode: otp.devCode };
}

// Nhập mã đúng → gắn số điện thoại đã xác thực vào tài khoản.
async function verifyPhoneCode(user, code) {
  const record = code ? await findValidCode(user._id, code, "phone-verify") : null;
  if (!record || !record.target) throw badRequest("Mã xác nhận không đúng hoặc đã hết hạn");
  user.phone = record.target;
  user.phoneVerified = true;
  try {
    await user.save();
  } catch (err) {
    if (err.code === 11000) throw conflict(PHONE_TAKEN);
    throw err;
  }
  record.isUsed = true;
  await record.save();
  await user.populate("grade");
  return { user: toPublicUser(user) };
}

// Chọn lớp (chỉ lớp đang mở).
async function setGrade(user, grade) {
  if (!grade) throw badRequest("Vui lòng chọn lớp");
  const target = await Grade.findById(grade).select("isPublished");
  if (!target || target.isPublished === false) throw badRequest("Lớp này chưa mở, em chọn lớp khác nhé");
  user.grade = grade;
  await user.save();
  await user.populate("grade");
  return { user: toPublicUser(user) };
}

// Mục tiêu mỗi ngày, đã xem hướng dẫn, kiểu cú đại diện.
async function updatePreferences(user, { dailyGoal, onboarded, avatarUrl }) {
  if (dailyGoal !== undefined) {
    const g = Number(dailyGoal);
    if (!Number.isInteger(g) || g < DAILY_GOAL_MIN || g > DAILY_GOAL_MAX) throw badRequest("Mục tiêu mỗi ngày từ 1 đến 10 bài");
    user.dailyGoal = g;
  }
  if (onboarded !== undefined) user.onboarded = !!onboarded;
  if (avatarUrl !== undefined) {
    const a = String(avatarUrl);
    if (a !== "" && !OWL_AVATAR.test(a)) throw badRequest("Kiểu cú không hợp lệ"); // không cho gắn link ảnh lạ
    user.avatarUrl = a || undefined;
  }
  await user.save();
  await user.populate("grade");
  return { user: toPublicUser(user) };
}

// Sửa thông tin cá nhân; đổi số điện thoại thì phải xác thực lại.
async function updateProfile(user, body) {
  const fullName = str(body.fullName);
  const email = str(body.email).toLowerCase();
  const phoneInput = str(body.phone);
  const dateOfBirth = str(body.dateOfBirth);
  const avatarUrl = str(body.avatarUrl);

  if (!fullName) throw badRequest("Vui lòng nhập họ và tên");
  const phone = phoneInput ? normalizePhone(phoneInput) : null;
  if (phoneInput && !phone) throw badRequest("Số điện thoại không đúng định dạng");
  if (phone && phone !== user.phone && (await phoneTakenByOther(phone, user._id))) throw conflict(PHONE_TAKEN);
  if (email && !EMAIL_REGEX.test(email)) throw badRequest("Email không đúng định dạng");
  if (email && email !== user.email && (await User.findOne({ email }))) throw conflict("Email đã được sử dụng");

  user.fullName = fullName;
  if (email) user.email = email;
  if ((phone || undefined) !== user.phone) user.phoneVerified = false;
  user.phone = phone || undefined;
  user.dateOfBirth = dateOfBirth || undefined;
  if (avatarUrl) user.avatarUrl = avatarUrl;
  await user.save();
  return { user: toPublicUser(user) };
}

// Ảnh đại diện tự tải lên (multer đã lưu file).
async function setUploadedAvatar(user, file) {
  if (!file) throw badRequest("Vui lòng chọn ảnh");
  user.avatarUrl = `/uploads/avatars/${file.filename}`;
  await user.save();
  return { user: toPublicUser(user) };
}

async function changePassword(userId, { currentPassword, newPassword, confirmNewPassword }) {
  if (!currentPassword || !newPassword || !confirmNewPassword) throw badRequest("Thiếu thông tin bắt buộc");
  if (newPassword.length < MIN_PASSWORD) throw badRequest("Mật khẩu mới phải có ít nhất 6 ký tự");
  if (newPassword !== confirmNewPassword) throw badRequest("Xác nhận mật khẩu mới không khớp");
  const user = await User.findById(userId).select("+password");
  if (!user.password || !(await user.matchPassword(currentPassword))) throw badRequest("Mật khẩu hiện tại không đúng");
  user.password = newPassword;
  await user.save();
  return null;
}

module.exports = { sendPhoneCode, verifyPhoneCode, setGrade, updatePreferences, updateProfile, setUploadedAvatar, changePassword };
