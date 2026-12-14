// Controller đấu trực tuyến: nhận request → gọi liveService → trả JSON.
const liveService = require("../../services/arena/liveService");
const handle = require("../../utils/asyncHandler");

// POST /arena/live – nút "Tìm đối thủ"
const liveQueue = handle(async (req, res) => {
  res.status(201).json({ success: true, data: await liveService.joinLive(req.user, req.body.subject) });
});

// GET /arena/live/:id – giao diện hỏi định kỳ trạng thái phòng + tiến độ đối thủ
const liveStatus = handle(async (req, res) => {
  res.json({ success: true, data: await liveService.liveStatus(req.user, req.params.id) });
});

// DELETE /arena/live/:id – huỷ khi đang chờ
const liveCancel = handle(async (req, res) => {
  res.json({ success: true, data: await liveService.cancelLive(req.user, req.params.id) });
});

module.exports = { liveQueue, liveStatus, liveCancel };
