const jwt = require("jsonwebtoken");

function generateAccessToken(user) {
  return jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.ACCESS_TOKEN_EXPIRES || "15m",
  });
}

function generateRefreshToken(user) {
  return jwt.sign({ id: user._id }, process.env.JWT_REFRESH_SECRET, {
    expiresIn: process.env.REFRESH_TOKEN_EXPIRES || "30d",
  });
}

// Web chạy chung tên miền zchess.edu.vn với các web khác (đường dẫn con /vitoan), nên cookie
// có tên riêng (REFRESH_COOKIE_NAME) và chỉ gửi cho API của web này (PUBLIC_BASE_PATH).
const REFRESH_COOKIE = process.env.REFRESH_COOKIE_NAME || "refreshToken";
const BASE_PATH = (process.env.PUBLIC_BASE_PATH || "").replace(/\/$/, "");
const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  ...(BASE_PATH ? { path: `${BASE_PATH}/api/auth` } : {}),
};

function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE, token, { ...COOKIE_OPTS, maxAge: 30 * 24 * 60 * 60 * 1000 });
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE, COOKIE_OPTS);
}

module.exports = { generateAccessToken, generateRefreshToken, setRefreshCookie, clearRefreshCookie, REFRESH_COOKIE };
