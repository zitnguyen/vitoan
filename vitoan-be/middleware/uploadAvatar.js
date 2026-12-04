// Nhận file ảnh đại diện (multer): chỉ ảnh, tối đa 5MB, lưu vào uploads/avatars.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

const MAX_SIZE = 5 * 1024 * 1024;
const uploadDir = path.join(__dirname, "..", "uploads", "avatars");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, uploadDir);
  },
  filename(req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase() || ".jpg";
    cb(null, `${req.user._id}-${crypto.randomBytes(6).toString("hex")}${ext}`);
  },
});

function fileFilter(req, file, cb) {
  if (!file.mimetype.startsWith("image/")) return cb(new Error("Chỉ chấp nhận file ảnh"));
  cb(null, true);
}

const upload = multer({ storage, fileFilter, limits: { fileSize: MAX_SIZE } });

// Middleware dùng trong route: nhận trường "avatar", lỗi thì trả 400 kèm lý do.
function avatarUpload(req, res, next) {
  upload.single("avatar")(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.code === "LIMIT_FILE_SIZE" ? "Ảnh không được vượt quá 5MB" : err.message || "Tải ảnh thất bại",
      });
    }
    next();
  });
}

module.exports = upload;
module.exports.avatarUpload = avatarUpload;
