// Controller lớp học: nhận request → gọi catalogService → trả JSON.
const catalog = require("../services/catalogService");
const handle = require("../utils/asyncHandler");

const list = handle(async (req, res) => res.json({ success: true, data: await catalog.listGrades(req.user) }));
const create = handle(async (req, res) => res.status(201).json({ success: true, data: await catalog.createGrade(req.body) }));
const update = handle(async (req, res) => res.json({ success: true, data: await catalog.updateGrade(req.params.id, req.body) }));
const remove = handle(async (req, res) => res.json({ success: true, data: await catalog.removeGrade(req.params.id) }));

module.exports = { list, create, update, remove };
