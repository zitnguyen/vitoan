// ============================================================================
// MÃ XÁC NHẬN (OTP) qua email / SMS: tạo, gửi, kiểm tra, giới hạn gửi lại.
// ============================================================================
const crypto = require("crypto");
const VerificationCode = require("../models/VerificationCode");
const { sendMailIfConfigured, buildOtpEmailHtml } = require("./emailService");
const { sendSms, buildOtpSmsText } = require("./smsService");
const { maskPhone } = require("../utils/phone");
const { HttpError } = require("../utils/httpError");

const CODE_TTL_MS = 15 * 60 * 1000; // mã có hiệu lực 15 phút
const RESEND_COOLDOWN_MS = 60 * 1000; // 60 giây mới được gửi lại
const MAX_ATTEMPTS = 5; // nhập sai quá 5 lần thì mã hết dùng được

// Chỉ lưu bản băm SHA-256 của mã, không lưu mã gốc.
const hashCode = (code) => crypto.createHash("sha256").update(code).digest("hex");

const sendFailed = () => new HttpError(502, "Không gửi được mã xác nhận, vui lòng thử lại sau ít phút");

// Mã hợp lệ = còn hạn, chưa dùng, chưa bị nhập sai quá 5 lần. Nhập sai thì tăng số lần sai.
async function findValidCode(userId, code, type) {
  const record = await VerificationCode.findOne({ user: userId, type, isUsed: false, expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 });
  if (!record || record.attempts >= MAX_ATTEMPTS) return null;
  const given = typeof code === "string" ? code.trim() : String(code ?? "").trim();
  if (record.codeHash !== hashCode(given)) {
    record.attempts += 1;
    await record.save();
    return null;
  }
  return record;
}

// Còn phải chờ bao nhiêu giây mới được gửi lại mã.
async function resendWaitSeconds(userId, type) {
  const last = await VerificationCode.findOne({ user: userId, type }).sort({ createdAt: -1 });
  if (!last) return 0;
  const left = last.createdAt.getTime() + RESEND_COOLDOWN_MS - Date.now();
  return left > 0 ? Math.ceil(left / 1000) : 0;
}

// Chưa hết thời gian chờ thì báo 429.
async function assertCanResend(userId, type) {
  const wait = await resendWaitSeconds(userId, type);
  if (wait > 0) throw new HttpError(429, `Vui lòng chờ ${wait} giây rồi gửi lại mã`);
}

// Tạo mã 6 số, lưu bản băm, gửi qua SMS hoặc email. Môi trường dev chưa có SMS thì trả devCode để thử.
async function issueOtp(user, type, channel, { subject, heading, target }) {
  const code = String(crypto.randomInt(100000, 999999));
  await VerificationCode.deleteMany({ user: user._id, type });
  await VerificationCode.create({ user: user._id, type, channel, target, codeHash: hashCode(code), expiresAt: new Date(Date.now() + CODE_TTL_MS) });

  if (channel === "phone") {
    const result = await sendSms({ to: target || user.phone, text: buildOtpSmsText(code) });
    const devCode = result.provider === "console" && process.env.NODE_ENV !== "production" ? code : undefined;
    return { delivered: result.sent, devCode };
  }

  const result = await sendMailIfConfigured({
    to: user.email,
    subject,
    text: `${heading}\n\nMã xác nhận của bạn là: ${code}\n\nMã có hiệu lực trong 15 phút. Nếu bạn không yêu cầu, hãy bỏ qua email này.`,
    html: buildOtpEmailHtml({ heading, code }),
  });
  if (!result.sent && !result.skipped) console.error("[otp] Gửi email thất bại:", result.error);
  if (result.skipped) console.info(`[otp] SMTP chưa cấu hình — mã OTP cho ${user.email}: ${code}`);
  return { delivered: true };
}

function maskEmail(email) {
  const [name, domain] = String(email).split("@");
  if (!domain) return email;
  return `${name.slice(0, 2)}${"*".repeat(Math.max(name.length - 2, 1))}@${domain}`;
}

// Che bớt nơi nhận mã khi hiển thị (09******12, ab***@gmail.com).
const maskTarget = (user, channel) => (channel === "phone" ? maskPhone(user.phone) : maskEmail(user.email));

module.exports = { sendFailed, findValidCode, assertCanResend, issueOtp, maskTarget };
