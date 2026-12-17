// Controller điểm danh: nhận request → gọi checkinService → trả JSON.
const checkinService = require("../services/checkinService");
const handle = require("../utils/asyncHandler");
const { readyMissionsSafely } = require("../services/missionService");

// GET /checkin – trạng thái thẻ điểm danh
const status = handle(async (req, res) => {
  res.json({ success: true, data: await checkinService.checkInStatus(req.user._id) });
});

// POST /checkin – bấm "Điểm danh"
const checkIn = handle(async (req, res) => {
  const data = await checkinService.checkIn(req.user._id);
  const missionsReady = await readyMissionsSafely(req.user._id);
  res.json({ success: true, data, missionsReady });
});

module.exports = { status, checkIn };
