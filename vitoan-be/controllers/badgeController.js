// Controller huy hiệu: nhận request → gọi badgeService → trả JSON.
const badgeService = require("../services/badgeService");
const handle = require("../utils/asyncHandler");

const progress = handle(async (req, res) => res.json({ success: true, data: await badgeService.refreshBadgeStats(req.user._id) }));
const list = handle(async (req, res) => res.json({ success: true, data: await badgeService.listBadges(req.user) }));
const myBadges = handle(async (req, res) => res.json({ success: true, data: await badgeService.myBadges(req.user._id) }));

// ----- Quản trị -----
const create = handle(async (req, res) => res.status(201).json({ success: true, data: await badgeService.createBadge(req.body) }));
const update = handle(async (req, res) => res.json({ success: true, data: await badgeService.updateBadge(req.params.id, req.body) }));
const remove = handle(async (req, res) => res.json({ success: true, data: await badgeService.removeBadge(req.params.id) }));
const award = handle(async (req, res) => res.status(201).json({ success: true, data: await badgeService.awardBadge(req.params.id, req.body.studentId) }));

module.exports = { list, myBadges, progress, create, update, remove, award };
