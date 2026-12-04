const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

// Ảnh minh hoạ cho câu hỏi / nội dung lý thuyết do admin tải lên.
const uploadDir = path.join(__dirname, "..", "uploads", "images");
fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED_EXT = [".png", ".jpg", ".jpeg", ".gif", ".webp"];

const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, uploadDir);
  },
  filename(req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase() || ".png";
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`);
  },
});

function fileFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!file.mimetype.startsWith("image/") || !ALLOWED_EXT.includes(ext)) {
    return cb(new Error("Chỉ chấp nhận file ảnh (png, jpg, gif, webp)"));
  }
  cb(null, true);
}

const upload = multer({ storage, fileFilter, limits: { fileSize: 5 * 1024 * 1024 } });

// Middleware dùng trong route: nhận trường "image", lỗi thì trả 400 kèm lý do.
function imageUpload(req, res, next) {
  upload.single("image")(req, res, (err) => {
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
module.exports.imageUpload = imageUpload;
