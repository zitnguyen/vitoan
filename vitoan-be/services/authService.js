// ============================================================================
// ĐĂNG KÝ / ĐĂNG NHẬP / QUÊN MẬT KHẨU / LÀM MỚI TOKEN
// Service trả về token; controller lo phần cookie (việc của tầng HTTP).
// ============================================================================
const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");
const User = require("../models/User");
const VerificationCode = require("../models/VerificationCode");
const { generateAccessToken, generateRefreshToken } = require("../utils/tokens");
const { normalizePhone, looksLikePhone } = require("../utils/phone");
const { permissionsOf } = require("../utils/rbac");
const { HttpError, badRequest, forbidden, notFound, conflict } = require("../utils/httpError");
const { sendFailed, findValidCode, assertCanResend, issueOtp, maskTarget } = require("./otpService");

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const MIN_PASSWORD = 6;
const MAX_LOGIN_FAILS = 5; // sai mật khẩu 5 lần…
const LOGIN_LOCK_MS = 15 * 60 * 1000; // …thì khoá 15 phút
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REGISTER_OTP = { subject: "Mã xác nhận đăng ký ViToan", heading: "Mã xác nhận hoàn tất đăng ký tài khoản ViToan của bạn là:" };
const RESET_OTP = { subject: "Mã đặt lại mật khẩu ViToan", heading: "Mã xác nhận đặt lại mật khẩu ViToan của bạn là:" };
const WRONG_CODE = "Mã xác nhận không đúng hoặc đã hết hạn";

const str = (value) => (typeof value === "string" ? value.trim() : "");
const rawStr = (value) => (typeof value === "string" ? value : "");

// Thông tin người dùng gửi về giao diện (không có mật khẩu).
function toPublicUser(user) {
  return {
    id: user._id,
    fullName: user.fullName,
    username: user.username,
    email: user.email,
    avatarUrl: user.avatarUrl,
    phone: user.phone,
    phoneVerified: !!user.phoneVerified,
    dateOfBirth: user.dateOfBirth,
    role: user.role,
    permissions: permissionsOf(user),
    grade: user.grade,
    points: user.points || 0,
    equippedFrame: user.equippedFrame || "",
    equippedTitle: user.equippedTitle || "",
    nameColor: user.nameColor || "",
    vipUntil: user.vipUntil || null,
    dailyGoal: user.dailyGoal || 3,
    onboarded: !!user.onboarded,
  };
}

// Phiên đăng nhập: access token (ngắn hạn, gửi trong JSON) + refresh token (dài hạn, controller đặt vào cookie httpOnly).
const sessionOf = (user) => ({ user: toPublicUser(user), accessToken: generateAccessToken(user), refreshToken: generateRefreshToken(user) });

// Tạo tên đăng nhập không trùng từ tên/email (bỏ dấu, chỉ chữ và số).
async function generateUniqueUsername(base) {
  const cleaned = (base || "hocsinh").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "").slice(0, 20) || "hocsinh";
  let candidate = cleaned;
  let suffix = 0;
  while (await User.findOne({ username: candidate })) candidate = `${cleaned}${++suffix}`;
  return candidate;
}

// Tìm theo tên đăng nhập, email, hoặc số điện thoại ĐÃ xác thực OTP.
function findUserByIdentifier(identifier) {
  const value = str(identifier).toLowerCase();
  if (!value) return null;
  const conditions = [{ username: value }, { email: value }];
  const phone = looksLikePhone(value) ? normalizePhone(value) : null;
  if (phone) conditions.push({ phone, phoneVerified: true });
  return User.findOne({ $or: conditions });
}

// Xoá đăng ký cũ chưa xác nhận trùng tên/email/số điện thoại (để đăng ký lại được).
async function purgeStalePending({ username, email, phone }) {
  const conditions = [{ username }];
  if (email) conditions.push({ email });
  if (phone) conditions.push({ phone });
  const candidates = await User.find({ $or: conditions, isActive: false, lastLoginAt: { $exists: false }, googleId: { $exists: false } }).select("_id");
  for (const c of candidates) {
    await VerificationCode.deleteMany({ user: c._id });
    await User.deleteOne({ _id: c._id });
  }
}

// Đăng ký: tạo tài khoản chưa kích hoạt + gửi mã xác nhận.
async function register(body) {
  const fullName = str(body.fullName);
  const password = rawStr(body.password);
  const emailInput = str(body.email).toLowerCase();
  const phoneInput = str(body.phone);
  const grade = str(body.grade);
  let username = str(body.username).toLowerCase();

  if (!fullName || !password) throw badRequest("Thiếu thông tin bắt buộc");
  if (!emailInput && !phoneInput) throw badRequest("Vui lòng nhập số điện thoại hoặc email");
  if (password.length < MIN_PASSWORD) throw badRequest("Mật khẩu phải có ít nhất 6 ký tự");
  if (password !== rawStr(body.confirmPassword)) throw badRequest("Xác nhận mật khẩu không khớp");
  const phone = phoneInput ? normalizePhone(phoneInput) : null;
  if (phoneInput && !phone) throw badRequest("Số điện thoại không đúng định dạng");
  const email = phone ? "" : emailInput; // có số điện thoại thì xác thực qua SMS
  if (email && !EMAIL_REGEX.test(email)) throw badRequest("Email không đúng định dạng");
  const channel = phone ? "phone" : "email";

  await purgeStalePending({ username, email, phone });
  if (username) {
    if (await User.findOne({ username })) throw conflict("Tên đăng nhập đã tồn tại");
  } else {
    username = await generateUniqueUsername(email ? email.split("@")[0] : fullName);
  }
  if (email && (await User.findOne({ email }))) throw conflict("Email đã được sử dụng");
  if (phone && (await User.findOne({ phone, phoneVerified: true }))) throw conflict("Số điện thoại đã được sử dụng");

  const user = await User.create({ fullName, username, password, email: email || undefined, phone: phone || undefined, phoneVerified: false, grade: grade || undefined, isActive: false });
  const otp = await issueOtp(user, "register-verify", channel, REGISTER_OTP);
  if (!otp.delivered) {
    await VerificationCode.deleteMany({ user: user._id });
    await User.deleteOne({ _id: user._id });
    throw sendFailed();
  }
  return {
    data: { username: user.username, channel, maskedTarget: maskTarget(user, channel), devCode: otp.devCode },
    message: `Mã xác nhận đã được gửi tới ${channel === "phone" ? "số điện thoại" : "hộp thư"}, vui lòng nhập mã để hoàn tất đăng ký.`,
  };
}

// Nhập mã đăng ký đúng → kích hoạt tài khoản và đăng nhập luôn.
async function verifyRegister(body) {
  const username = str(body.username).toLowerCase();
  if (!username || !body.code) throw badRequest("Thiếu thông tin bắt buộc");
  const user = await User.findOne({ username });
  const record = user && !user.isActive && (await findValidCode(user._id, body.code, "register-verify"));
  if (!user || !record) throw badRequest(WRONG_CODE);

  user.isActive = true;
  if (record.channel === "phone") user.phoneVerified = true;
  try {
    await user.save();
  } catch (err) {
    if (err.code === 11000) throw conflict("Số điện thoại đã được sử dụng");
    throw err;
  }
  await user.populate("grade");
  record.isUsed = true;
  await record.save();
  return sessionOf(user);
}

async function resendRegister(body) {
  const username = str(body.username).toLowerCase();
  const user = username ? await User.findOne({ username }) : null;
  if (!user || user.isActive) throw badRequest("Không tìm thấy đăng ký đang chờ xác nhận");
  await assertCanResend(user._id, "register-verify");
  const channel = user.phone && !user.email ? "phone" : "email";
  const otp = await issueOtp(user, "register-verify", channel, REGISTER_OTP);
  if (!otp.delivered) throw sendFailed();
  return { channel, maskedTarget: maskTarget(user, channel), devCode: otp.devCode };
}

// Đăng nhập: sai 5 lần liên tiếp thì khoá 15 phút.
async function login(body) {
  const identifier = str(body.username);
  const password = rawStr(body.password);
  if (!identifier || !password) throw badRequest("Vui lòng nhập số điện thoại, email hoặc tên đăng nhập và mật khẩu");

  const user = await findUserByIdentifier(identifier).select("+password").populate("grade");
  if (user && user.lockUntil && user.lockUntil > new Date()) {
    const minutes = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
    throw new HttpError(429, `Nhập sai mật khẩu quá nhiều lần, vui lòng thử lại sau ${minutes} phút`);
  }
  if (!user || !(await user.matchPassword(password))) {
    if (user) {
      const fails = (user.failedLoginCount || 0) + 1;
      const lock = fails >= MAX_LOGIN_FAILS;
      await User.updateOne({ _id: user._id }, { $set: { failedLoginCount: lock ? 0 : fails, ...(lock ? { lockUntil: new Date(Date.now() + LOGIN_LOCK_MS) } : {}) } });
    }
    throw new HttpError(401, "Sai thông tin đăng nhập hoặc mật khẩu");
  }
  if (!user.isActive) throw forbidden("Tài khoản chưa xác thực, vui lòng đăng ký lại để nhận mã mới");
  if (user.status === "suspended") throw forbidden("Tài khoản đang bị tạm khóa, vui lòng liên hệ quản trị viên");
  if (user.status === "disabled") throw forbidden("Tài khoản đã bị vô hiệu hóa");

  user.lastLoginAt = new Date();
  user.failedLoginCount = 0;
  user.lockUntil = undefined;
  await user.save();
  return sessionOf(user);
}

// Đăng nhập Google: kiểm tra token Google, chưa có tài khoản thì tạo mới.
async function googleLogin({ credential }) {
  if (!credential) throw badRequest("Thiếu Google credential");
  if (!process.env.GOOGLE_CLIENT_ID) throw new HttpError(500, "Server chưa cấu hình đăng nhập Google");
  let payload;
  try {
    payload = (await googleClient.verifyIdToken({ idToken: credential, audience: process.env.GOOGLE_CLIENT_ID })).getPayload();
  } catch (err) {
    if (err.message && err.message.includes("Token used too late")) throw new HttpError(401, "Phiên đăng nhập Google đã hết hạn, thử lại");
    throw err;
  }
  if (!payload?.email) throw badRequest("Không lấy được thông tin tài khoản Google");

  let user = await User.findOne({ $or: [{ googleId: payload.sub }, { email: payload.email }] });
  if (!user) {
    const username = await generateUniqueUsername(payload.email.split("@")[0]);
    user = await User.create({ fullName: payload.name || username, username, email: payload.email, googleId: payload.sub, avatarUrl: payload.picture, role: "Student" });
  } else {
    let changed = false;
    if (!user.googleId) {
      user.googleId = payload.sub;
      changed = true;
    }
    const usingGoogleOrNone = !user.avatarUrl || /googleusercontent\.com/.test(user.avatarUrl);
    if (payload.picture && usingGoogleOrNone && user.avatarUrl !== payload.picture) {
      user.avatarUrl = payload.picture;
      changed = true;
    }
    if (changed) await user.save();
  }
  if (!user.isActive) throw forbidden("Tài khoản đã bị khóa");
  await user.populate("grade");
  return sessionOf(user);
}

const identifierOf = (body) => str(body.identifier) || str(body.email);

// Quên mật khẩu: gửi mã qua số điện thoại đã xác thực hoặc email.
async function forgotPassword(body) {
  const identifier = identifierOf(body);
  if (!identifier) throw badRequest("Vui lòng nhập số điện thoại, email hoặc tên đăng nhập");
  const user = await findUserByIdentifier(identifier);
  if (!user) throw notFound("Không tìm thấy tài khoản này trong hệ thống");
  const hasPhone = !!(user.phone && user.phoneVerified);
  let channel = null;
  if (hasPhone && looksLikePhone(identifier)) channel = "phone";
  else if (user.email) channel = "email";
  else if (hasPhone) channel = "phone";
  if (!channel) throw badRequest("Tài khoản này chưa có email hoặc số điện thoại đã xác thực để lấy lại mật khẩu");

  await assertCanResend(user._id, "password-reset");
  const otp = await issueOtp(user, "password-reset", channel, RESET_OTP);
  if (!otp.delivered) throw sendFailed();
  return { channel, maskedTarget: maskTarget(user, channel), devCode: otp.devCode };
}

async function verifyResetCode(body) {
  const identifier = identifierOf(body);
  if (!identifier || !body.code) throw badRequest("Thiếu thông tin bắt buộc");
  const user = await findUserByIdentifier(identifier);
  if (!(user && (await findValidCode(user._id, body.code, "password-reset")))) throw badRequest(WRONG_CODE);
  return null;
}

async function resetPassword(body) {
  const identifier = identifierOf(body);
  const { code, newPassword, confirmNewPassword } = body;
  if (!identifier || !code || !newPassword || !confirmNewPassword) throw badRequest("Thiếu thông tin bắt buộc");
  if (newPassword.length < MIN_PASSWORD) throw badRequest("Mật khẩu mới phải có ít nhất 6 ký tự");
  if (newPassword !== confirmNewPassword) throw badRequest("Xác nhận mật khẩu không khớp");
  const user = await findUserByIdentifier(identifier);
  const record = user && (await findValidCode(user._id, code, "password-reset"));
  if (!record) throw badRequest(WRONG_CODE);
  user.password = newPassword; // model tự băm mật khẩu khi lưu
  await user.save();
  record.isUsed = true;
  await record.save();
  return null;
}

// Đổi refresh token (trong cookie) lấy access token mới.
async function refreshAccessToken(token) {
  if (!token) throw new HttpError(401, "Không có refresh token");
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
  } catch {
    throw new HttpError(401, "Refresh token hết hạn");
  }
  const user = await User.findById(decoded.id);
  if (!user) throw new HttpError(401, "Tài khoản không hợp lệ");
  return { accessToken: generateAccessToken(user) };
}

module.exports = {
  EMAIL_REGEX,
  MIN_PASSWORD,
  toPublicUser,
  register,
  verifyRegister,
  resendRegister,
  login,
  googleLogin,
  forgotPassword,
  verifyResetCode,
  resetPassword,
  refreshAccessToken,
};
