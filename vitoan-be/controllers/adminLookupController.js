// Controller tra cứu theo ID: gọi lookupService → trả JSON.
const lookupService = require("../services/lookupService");
const handle = require("../utils/asyncHandler");

const lookup = handle(async (req, res) => res.json({ success: true, data: await lookupService.lookup(req.params.id) }));

module.exports = { lookup };
