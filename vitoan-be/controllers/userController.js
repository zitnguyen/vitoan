// Controller người dùng: nhận request → gọi accountService / rankingService → trả JSON.
const accountService = require("../services/accountService");
const rankingService = require("../services/rankingService");
const handle = require("../utils/asyncHandler");

// ----- Quản lý tài khoản -----
const myRoles = (req, res) => res.json({ success: true, data: accountService.myRoles(req.user) });
const listStudents = handle(async (req, res) => res.json({ success: true, data: await accountService.listStudents() }));
const list = handle(async (req, res) => res.json({ success: true, data: await accountService.listAccounts(req.user, req.query) }));
const getOne = handle(async (req, res) => res.json({ success: true, data: await accountService.getAccount(req.user, req.params.id) }));
const create = handle(async (req, res) => res.status(201).json({ success: true, data: await accountService.createAccount(req.user, req.body) }));
const update = handle(async (req, res) => res.json({ success: true, data: await accountService.updateAccount(req.user, req.params.id, req.body) }));
const updateStatus = handle(async (req, res) => res.json({ success: true, data: await accountService.updateStatus(req.user, req.params.id, req.body.status) }));
const listLessonProgress = handle(async (req, res) => res.json({ success: true, data: await accountService.listLessonProgress(req.params.id) }));
const setLessonProgress = handle(async (req, res) => res.json({ success: true, data: await accountService.setLessonProgress(req.params.id, req.body) }));

// ----- Bảng xếp hạng & trang chủ -----
const leaderboard = handle(async (req, res) => res.json({ success: true, data: await rankingService.classLeaderboard(req.user, req.query.semester) }));
const publicLeaderboard = handle(async (req, res) => res.json({ success: true, data: await rankingService.publicLeaderboard(req.query.grade) }));
const publicStats = handle(async (req, res) => res.json({ success: true, data: await rankingService.publicStats() }));

module.exports = { myRoles, listLessonProgress, setLessonProgress, listStudents, list, getOne, create, update, updateStatus, leaderboard, publicLeaderboard, publicStats };
