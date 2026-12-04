// Controller tải ảnh minh hoạ (admin): ảnh tải lên hoặc ảnh do AI tạo.
const { generateImage } = require("../services/ai/image");
const { badRequest } = require("../utils/httpError");
const handle = require("../utils/asyncHandler");

// POST /upload/image – multer đã lưu file, trả về đường dẫn.
const uploadImage = handle(async (req, res) => {
  if (!req.file) throw badRequest("Chưa chọn ảnh");
  res.status(201).json({ success: true, data: { url: `/uploads/images/${req.file.filename}` } });
});

// POST /upload/ai-image – AI tạo ảnh từ mô tả; lỗi từ dịch vụ AI (statusCode) trả nguyên thông báo.
async function aiImage(req, res, next) {
  try {
    res.status(201).json({ success: true, data: { url: await generateImage(req.body?.prompt) } });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
    next(err);
  }
}

module.exports = { uploadImage, aiImage };
