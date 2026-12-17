// Controller tải ảnh minh hoạ (admin).
const { badRequest } = require("../utils/httpError");
const handle = require("../utils/asyncHandler");

// POST /upload/image – multer đã lưu file, trả về đường dẫn.
const uploadImage = handle(async (req, res) => {
  if (!req.file) throw badRequest("Chưa chọn ảnh");
  res.status(201).json({ success: true, data: { url: `/uploads/images/${req.file.filename}` } });
});

module.exports = { uploadImage };
