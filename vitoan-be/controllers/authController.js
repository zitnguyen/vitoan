// Controller tài khoản: nhận request → gọi authService / profileService → trả JSON.
// Riêng cookie refresh token là việc của tầng HTTP nên đặt ở đây.
const authService = require("../services/authService");
const profileService = require("../services/profileService");
const { setRefreshCookie } = require("../utils/tokens");
const handle = require("../utils/asyncHandler");

// Đăng nhập thành công: refresh token vào cookie httpOnly, access token trả trong JSON.
function sendSession(res, { user, accessToken, refreshToken }) {
  setRefreshCookie(res, refreshToken);
  res.json({ success: true, data: { user, accessToken } });
}

// ----- Đăng ký / đăng nhập -----
const register = handle(async (req, res) => res.status(201).json({ success: true, ...(await authService.register(req.body)) }));
const verifyRegisterCode = handle(async (req, res) => sendSession(res, await authService.verifyRegister(req.body)));
const resendRegisterCode = handle(async (req, res) => res.json({ success: true, data: await authService.resendRegister(req.body) }));
const login = handle(async (req, res) => sendSession(res, await authService.login(req.body)));
const googleAuth = handle(async (req, res) => sendSession(res, await authService.googleLogin(req.body)));

// ----- Quên mật khẩu -----
const forgotPassword = handle(async (req, res) => res.json({ success: true, data: await authService.forgotPassword(req.body), message: "Mã xác nhận đã được gửi." }));
const verifyResetCode = handle(async (req, res) => res.json({ success: true, data: await authService.verifyResetCode(req.body) }));
const resetPassword = handle(async (req, res) => res.json({ success: true, data: await authService.resetPassword(req.body), message: "Đặt lại mật khẩu thành công" }));

// ----- Hồ sơ -----
const sendPhoneCode = handle(async (req, res) => res.json({ success: true, data: await profileService.sendPhoneCode(req.user, req.body.phone) }));
const verifyPhoneCode = handle(async (req, res) => res.json({ success: true, data: await profileService.verifyPhoneCode(req.user, req.body.code), message: "Đã xác thực số điện thoại" }));
const setGrade = handle(async (req, res) => res.json({ success: true, data: await profileService.setGrade(req.user, req.body.grade) }));
const updatePreferences = handle(async (req, res) => res.json({ success: true, data: await profileService.updatePreferences(req.user, req.body) }));
const updateProfile = handle(async (req, res) => res.json({ success: true, data: await profileService.updateProfile(req.user, req.body), message: "Cập nhật thông tin thành công" }));
const uploadAvatar = handle(async (req, res) => res.json({ success: true, data: await profileService.setUploadedAvatar(req.user, req.file) }));
const changePassword = handle(async (req, res) => res.json({ success: true, data: await profileService.changePassword(req.user._id, req.body), message: "Cập nhật mật khẩu thành công" }));

// ----- Phiên đăng nhập -----
const refresh = handle(async (req, res) => res.json({ success: true, data: await authService.refreshAccessToken(req.cookies?.refreshToken) }));

function logout(req, res) {
  res.clearCookie("refreshToken");
  res.json({ success: true, data: null });
}

function me(req, res) {
  res.json({ success: true, data: { user: authService.toPublicUser(req.user) } });
}

module.exports = {
  register,
  verifyRegisterCode,
  resendRegisterCode,
  login,
  googleAuth,
  forgotPassword,
  verifyResetCode,
  resetPassword,
  sendPhoneCode,
  verifyPhoneCode,
  setGrade,
  updateProfile,
  updatePreferences,
  uploadAvatar,
  changePassword,
  refresh,
  logout,
  me,
};
