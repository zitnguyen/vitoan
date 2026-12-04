// Controller điểm danh: nhận request → gọi checkinService → trả JSON.
const checkinService = require("../services/checkinService");
const handle = require("../utils/asyncHandler");

// GET /checkin – trạng thái thẻ điểm danh
const status = handle(async (req, res) => {
  res.json({ success: true, data: await checkinService.checkInStatus(req.user._id) });
});

// POST /checkin – bấm "Điểm danh"
const checkIn = handle(async (req, res) => {
  res.json({ success: true, data: await checkinService.checkIn(req.user._id) });
});

module.exports = { status, checkIn };
