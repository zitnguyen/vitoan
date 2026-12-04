// Controller trợ lý AI: nhận request → gọi chatService → trả JSON.
const chatService = require("../services/chatService");
const handle = require("../utils/asyncHandler");

const listConversations = handle(async (req, res) => res.json({ success: true, data: await chatService.listConversations(req.user._id) }));
const getConversation = handle(async (req, res) => res.json({ success: true, data: await chatService.getConversation(req.user._id, req.params.id) }));
const removeConversation = handle(async (req, res) => res.json({ success: true, data: await chatService.removeConversation(req.user._id, req.params.id) }));

// Gửi tin: lỗi từ dịch vụ AI (statusCode) trả nguyên thông báo.
async function sendMessage(req, res, next) {
  try {
    res.json({ success: true, data: await chatService.sendMessage(req.user._id, req.params.id, req.body.message) });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
    next(err);
  }
}

module.exports = { listConversations, getConversation, sendMessage, removeConversation };
