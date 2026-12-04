// Controller thách đấu bạn: nhận request → gọi challengeService → trả JSON.
const challengeService = require("../../services/arena/challengeService");
const handle = require("../../utils/asyncHandler");

// POST /arena/challenges – gửi lời thách (body.subject, body.opponent nếu thách riêng)
const createChallenge = handle(async (req, res) => {
  res.status(201).json({ success: true, data: await challengeService.createChallenge(req.user, req.body) });
});

// POST /arena/challenges/:id/decline – từ chối / bỏ qua
const declineChallenge = handle(async (req, res) => {
  res.json({ success: true, data: await challengeService.declineChallenge(req.user, req.params.id) });
});

// DELETE /arena/challenges/:id – người thách huỷ lời mời
const cancelChallenge = handle(async (req, res) => {
  res.json({ success: true, data: await challengeService.cancelChallenge(req.user, req.params.id) });
});

module.exports = { createChallenge, declineChallenge, cancelChallenge };
