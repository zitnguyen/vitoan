// Controller tổng quan trang quản trị: gọi adminStatsService → trả JSON.
const adminStatsService = require("../services/adminStatsService");
const handle = require("../utils/asyncHandler");

const overview = handle(async (req, res) => res.json({ success: true, data: await adminStatsService.overview() }));

module.exports = { overview };
