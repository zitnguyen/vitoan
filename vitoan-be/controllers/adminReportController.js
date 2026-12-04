// Controller báo cáo học tập: gọi reportService → trả JSON.
const reportService = require("../services/reportService");
const handle = require("../utils/asyncHandler");

const classReport = handle(async (req, res) => res.json({ success: true, data: await reportService.classReport(req.query) }));
const studentReport = handle(async (req, res) => res.json({ success: true, data: await reportService.studentReport(req.params.id) }));

module.exports = { classReport, studentReport };
