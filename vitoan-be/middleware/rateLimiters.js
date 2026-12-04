// Tất cả bộ giới hạn số lần gọi API đặt chung một chỗ.
const rateLimit = require("express-rate-limit");
const { ipKeyGenerator } = rateLimit;

const isProduction = process.env.NODE_ENV === "production";
const MINUTE = 60 * 1000;
const RATE_LIMIT_MESSAGE = { success: false, message: "Quá nhiều yêu cầu, vui lòng thử lại sau ít phút" };
const base = { standardHeaders: true, legacyHeaders: false };

// Toàn bộ /api: 500 lượt / 15 phút mỗi IP (máy dev nới rộng).
const apiLimiter = rateLimit({ ...base, windowMs: 15 * MINUTE, max: isProduction ? 500 : 10000, message: RATE_LIMIT_MESSAGE });

// Đăng nhập / đăng ký / quên mật khẩu: chống dò mật khẩu.
const authLimiter = rateLimit({ ...base, windowMs: 15 * MINUTE, max: isProduction ? 20 : 500, message: RATE_LIMIT_MESSAGE });
const AUTH_PATHS = [
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/verify-register",
  "/api/auth/resend-register",
  "/api/auth/forgot-password",
  "/api/auth/verify-reset-code",
  "/api/auth/reset-password",
];

// Gửi mã OTP (email / SMS): tốn tiền nên chặn chặt hơn.
const otpSendLimiter = rateLimit({
  ...base,
  windowMs: 60 * MINUTE,
  max: isProduction ? 10 : 200,
  message: { success: false, message: "Bạn đã yêu cầu gửi mã quá nhiều lần, vui lòng thử lại sau" },
});
const OTP_SEND_PATHS = ["/api/auth/register", "/api/auth/resend-register", "/api/auth/forgot-password", "/api/auth/phone/send"];

// Khách làm thử (chưa đăng nhập): 30 lần / giờ.
const guestLimiter = rateLimit({
  ...base,
  windowMs: 60 * MINUTE,
  max: 30,
  message: { success: false, message: "Bạn đã làm thử quá nhiều lần, vui lòng đăng ký tài khoản để tiếp tục" },
});

// "Kiểm tra đáp án" một câu: 3 lần / 10 phút cho mỗi người × mỗi câu (đặt sau optionalAuth để biết req.user).
const checkAnswerLimiter = rateLimit({
  ...base,
  windowMs: 10 * MINUTE,
  limit: 3,
  keyGenerator: (req) => `${req.user ? String(req.user._id) : ipKeyGenerator(req.ip)}:${req.params.id}`,
  message: { success: false, message: "Em đã kiểm tra câu này nhiều lần rồi, hãy suy nghĩ kỹ hơn hoặc thử lại sau ít phút nhé!" },
});

module.exports = { apiLimiter, authLimiter, AUTH_PATHS, otpSendLimiter, OTP_SEND_PATHS, guestLimiter, checkAnswerLimiter };
