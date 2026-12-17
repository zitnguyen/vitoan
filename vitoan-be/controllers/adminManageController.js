// Controller trang quản trị (danh mục, bình luận, đổi quà, thông báo chung, đấu trường):
// nhận request → gọi service → trả JSON.
const catalogService = require("../services/catalogService");
const commentService = require("../services/commentService");
const chatService = require("../services/chatService");
const rewardService = require("../services/rewardService");
const broadcastService = require("../services/broadcastService");
const arenaAdmin = require("../services/arena/adminService");
const handle = require("../utils/asyncHandler");

// ----- Lớp & Môn -----
const catalog = handle(async (req, res) => res.json({ success: true, data: await catalogService.catalogOverview() }));

// ----- Bình luận -----
const listComments = handle(async (req, res) => {
  const { items, total, pages } = await commentService.adminList(req.query);
  res.json({ success: true, data: items, total, pages });
});
const bulkDeleteComments = handle(async (req, res) => res.json({ success: true, data: await commentService.bulkDelete(req.body.ids) }));

// ----- Trợ lý AI: xem lại cuộc trò chuyện -----
const listChats = handle(async (req, res) => {
  const { items, total, pages } = await chatService.adminList(req.query);
  res.json({ success: true, data: items, total, pages });
});
const getChat = handle(async (req, res) => res.json({ success: true, data: await chatService.adminOne(req.params.id) }));

// ----- Đơn đổi quà -----
const listRedemptions = handle(async (req, res) => {
  const { items, total, pending, pages } = await rewardService.listRedemptions(req.query);
  res.json({ success: true, data: items, total, pending, pages });
});
const updateRedemption = handle(async (req, res) => res.json({ success: true, data: await rewardService.updateRedemption(req.params.id, req.body) }));

// ----- Thông báo chung -----
const listBroadcasts = handle(async (req, res) => res.json({ success: true, data: await broadcastService.listBroadcasts() }));
const sendBroadcast = handle(async (req, res) => res.status(201).json({ success: true, data: await broadcastService.sendBroadcast(req.user, req.body) }));

// ----- Đấu trường -----
const arenaOverview = handle(async (req, res) => res.json({ success: true, data: await arenaAdmin.overview() }));
const arenaPoolOverview = handle(async (req, res) => res.json({ success: true, data: await arenaAdmin.poolOverview(req.query) }));
const arenaPoolQuestions = handle(async (req, res) => res.json({ success: true, data: await arenaAdmin.poolQuestions(req.query.lesson) }));
const arenaSample = handle(async (req, res) => res.json({ success: true, data: await arenaAdmin.sampleQuestions(req.query) }));
const setArenaLessons = handle(async (req, res) => res.json({ success: true, data: await arenaAdmin.setLessonsEnabled(req.body.ids, req.body.enabled) }));
const setArenaQuestion = handle(async (req, res) => res.json({ success: true, data: await arenaAdmin.setQuestionExcluded(req.params.id, req.body.excluded) }));
const updateArenaConfig = handle(async (req, res) => res.json({ success: true, data: await arenaAdmin.updateConfig(req.user, req.body), message: "Đã lưu cấu hình Đấu trường" }));
module.exports = {
  catalog,
  listComments,
  bulkDeleteComments,
  listChats,
  getChat,
  listRedemptions,
  updateRedemption,
  listBroadcasts,
  sendBroadcast,
  arenaOverview,
  updateArenaConfig,
  arenaPoolOverview,
  arenaPoolQuestions,
  setArenaLessons,
  setArenaQuestion,
  arenaSample,
};
