// Controller đấu trường: chỉ nhận request → gọi service → trả JSON. Logic nằm ở services/arena/.
const lobbyService = require("../../services/arena/lobbyService");
const runService = require("../../services/arena/runService");
const challengeService = require("../../services/arena/challengeService");
const handle = require("../../utils/asyncHandler");

// GET /arena/overview?subject= – dữ liệu trang sảnh
const overview = handle(async (req, res) => {
  res.json({ success: true, data: await lobbyService.buildOverview(req.user, req.query.subject) });
});

// GET /arena/classmates – bạn cùng lớp để chọn thách đấu
const classmates = handle(async (req, res) => {
  res.json({ success: true, data: await lobbyService.listClassmates(req.user) });
});

// POST /arena/runs – "Chơi ngay" (body.subject) hoặc nhận lời thách (body.challengeId)
const startRun = handle(async (req, res) => { // [ĐT] nút Chơi ngay / Nhận lời
  const { subject, challengeId } = req.body;
  const data = challengeId
    ? await challengeService.acceptChallenge(req.user, challengeId)
    : await runService.startSolo(req.user, subject);
  res.status(201).json({ success: true, data });
});

// POST /arena/runs/:id/answer – trả lời một câu
const answer = handle(async (req, res) => {
  res.json({ success: true, data: await runService.answerQuestion(req.user, req.params.id, req.body) });
});

// POST /arena/runs/:id/fifty – trợ giúp 50:50
const fifty = handle(async (req, res) => {
  res.json({ success: true, data: await runService.useFifty(req.user, req.params.id, req.body.question) });
});

// POST /arena/runs/:id/finish – kết thúc lượt (xong câu 10 hoặc bấm Thoát)
const finish = handle(async (req, res) => {
  res.json({ success: true, data: await runService.finishRun(req.user, req.params.id) });
});

module.exports = { overview, classmates, startRun, answer, fifty, finish };
