// Controller chủ đề (chương): nhận request → gọi catalogService → trả JSON.
const catalog = require("../services/catalogService");
const handle = require("../utils/asyncHandler");

const list = handle(async (req, res) => res.json({ success: true, data: await catalog.listChapters(req.query) }));
const create = handle(async (req, res) => res.status(201).json({ success: true, data: await catalog.createChapter(req.body) }));
const update = handle(async (req, res) => res.json({ success: true, data: await catalog.updateChapter(req.params.id, req.body) }));
const remove = handle(async (req, res) => res.json({ success: true, data: await catalog.removeChapter(req.params.id) }));

module.exports = { list, create, update, remove };
