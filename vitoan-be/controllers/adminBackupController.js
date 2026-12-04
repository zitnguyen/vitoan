// Controller sao lưu: gọi backupService; header tải file là việc của tầng HTTP nên đặt ở đây.
const backupService = require("../services/backupService");
const handle = require("../utils/asyncHandler");

const exportBackup = handle(async (req, res) => {
  const backup = await backupService.exportBackup();
  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader("Content-Disposition", `attachment; filename="vitoan-backup-${stamp}.json"`);
  res.json(backup);
});

const importBackup = handle(async (req, res) => res.json({ success: true, data: await backupService.importBackup(req.body) }));

module.exports = { exportBackup, importBackup };
