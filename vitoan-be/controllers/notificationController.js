// Controller thông báo: nhận request → gọi notificationService → trả JSON.
const notificationService = require("../services/notificationService");
const handle = require("../utils/asyncHandler");

const list = handle(async (req, res) => res.json({ success: true, data: await notificationService.listNotifications(req.user) }));
const markRead = handle(async (req, res) => res.json({ success: true, data: await notificationService.markRead(req.user._id, req.params.id) }));
const markAllRead = handle(async (req, res) => res.json({ success: true, data: await notificationService.markAllRead(req.user._id) }));

module.exports = { list, markRead, markAllRead };
