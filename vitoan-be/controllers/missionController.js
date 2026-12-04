// Controller nhiệm vụ: nhận request → gọi missionService → trả JSON.
const missionService = require("../services/missionService");
const handle = require("../utils/asyncHandler");

// GET /missions – danh sách (học sinh kèm tiến độ)
const list = handle(async (req, res) => {
  res.json({ success: true, data: await missionService.listMissions(req.user) });
});

// POST /missions/:id/claim – nhận thưởng
const claim = handle(async (req, res) => {
  res.json({ success: true, data: await missionService.claimMission(req.user._id, req.params.id) });
});

// ----- Quản trị -----
const create = handle(async (req, res) => {
  res.status(201).json({ success: true, data: await missionService.createMission(req.body) });
});

const update = handle(async (req, res) => {
  res.json({ success: true, data: await missionService.updateMission(req.params.id, req.body) });
});

const remove = handle(async (req, res) => {
  res.json({ success: true, data: await missionService.removeMission(req.params.id) });
});

module.exports = { list, claim, create, update, remove };
