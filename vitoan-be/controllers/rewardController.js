// Controller đổi quà: nhận request → gọi rewardService → trả JSON.
const rewardService = require("../services/rewardService");
const handle = require("../utils/asyncHandler");

// GET /rewards – danh sách quà
const list = handle(async (req, res) => {
  res.json({ success: true, data: await rewardService.listRewards(req.user) });
});

// GET /rewards/me – lịch sử đổi quà
const myRedemptions = handle(async (req, res) => {
  res.json({ success: true, data: await rewardService.myRedemptions(req.user._id) });
});

// GET /rewards/inventory – tủ đồ
const inventory = handle(async (req, res) => {
  res.json({ success: true, data: await rewardService.inventory(req.user._id) });
});

// POST /rewards/:id/redeem – đổi quà
const redeem = handle(async (req, res) => {
  res.status(201).json({ success: true, data: await rewardService.redeem(req.user._id, req.params.id) });
});

// POST /rewards/equip – trang bị / bỏ trang bị
const equip = handle(async (req, res) => {
  res.json({ success: true, data: await rewardService.equip(req.user._id, req.body) });
});

// ----- Quản trị -----
const create = handle(async (req, res) => {
  res.status(201).json({ success: true, data: await rewardService.createReward(req.body) });
});

const update = handle(async (req, res) => {
  res.json({ success: true, data: await rewardService.updateReward(req.params.id, req.body) });
});

const remove = handle(async (req, res) => {
  res.json({ success: true, data: await rewardService.removeReward(req.params.id) });
});

module.exports = { list, myRedemptions, inventory, redeem, equip, create, update, remove };
