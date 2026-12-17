// Lỗi nghiệp vụ có mã HTTP. Service ném lỗi này, middleware errorHandler trả về cho trình duyệt.
// Nhờ vậy service không cần biết tới req/res, controller chỉ việc gọi service.
class HttpError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra; // dữ liệu kèm theo (vd. danh sách bài còn thiếu khi đề bị khoá)
    this.expose = true; // thông báo viết cho người dùng → luôn hiện, kể cả mã 5xx
  }
}

const badRequest = (message, extra) => new HttpError(400, message, extra); // 400: dữ liệu sai / chưa đủ điều kiện
const forbidden = (message, extra) => new HttpError(403, message, extra); // 403: không có quyền
const notFound = (message, extra) => new HttpError(404, message, extra); // 404: không tìm thấy
const conflict = (message, extra) => new HttpError(409, message, extra); // 409: làm trùng (đã làm rồi)

const tooMany = (message, extra) => new HttpError(429, message, extra); // 429: gửi quá nhiều / hết lượt trong ngày

module.exports = { HttpError, badRequest, forbidden, notFound, conflict, tooMany };
