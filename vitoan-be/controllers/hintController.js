// Controller gợi ý AI: nhận request → gọi aiAssistService → trả JSON.
const aiAssistService = require("../services/aiAssistService");
const handle = require("../utils/asyncHandler");

// POST /questions/:id/hint
const getHint = handle(async (req, res) => res.json({ success: true, data: await aiAssistService.getHint(req.user, req.params.id) }));

module.exports = { getHint };
