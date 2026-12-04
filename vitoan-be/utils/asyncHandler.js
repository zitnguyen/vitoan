// Bọc hàm controller async: lỗi (kể cả HttpError do service ném) được chuyển cho middleware errorHandler.
// Nhờ vậy controller không cần lặp lại try/catch.
const asyncHandler = (fn) => async (req, res, next) => {
  try {
    await fn(req, res, next);
  } catch (err) {
    next(err);
  }
};

module.exports = asyncHandler;
