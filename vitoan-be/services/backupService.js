// ============================================================================
// SAO LƯU / KHÔI PHỤC NỘI DUNG HỌC TẬP
// Chỉ sao lưu nội dung (không có tài khoản, mật khẩu hay bài làm của học sinh).
// ============================================================================
const mongoose = require("mongoose");
const { badRequest } = require("../utils/httpError");

const BACKUP_APP = "vitoan";
const BACKUP_VERSION = 1;
const COLLECTIONS = {
  grades: "Grade",
  subjects: "Subject",
  chapters: "Chapter",
  lessons: "Lesson",
  questions: "Question",
  practiceSets: "PracticeSet",
  tests: "Test",
  reviewContents: "ReviewContent",
  rewards: "Reward",
  missions: "Mission",
  badges: "Badge",
  articles: "Article",
};

const model = (name) => require(`../models/${name}`);

// Toàn bộ nội dung thành một object JSON.
async function exportBackup() {
  const data = {};
  for (const [key, name] of Object.entries(COLLECTIONS)) data[key] = await model(name).find({}).lean();
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data };
}

// Khôi phục kiểu "gộp": ghi đè/thêm theo _id, KHÔNG xoá dữ liệu hiện có.
async function importBackup(body) {
  if (!body || body.app !== BACKUP_APP || typeof body.data !== "object") throw badRequest("File sao lưu không hợp lệ");
  const summary = {};
  for (const [key, name] of Object.entries(COLLECTIONS)) {
    const docs = body.data[key];
    if (!Array.isArray(docs) || docs.length === 0) continue;
    const ops = docs.filter((d) => d && mongoose.isValidObjectId(d._id)).map((d) => ({ replaceOne: { filter: { _id: d._id }, replacement: d, upsert: true } }));
    if (ops.length) await model(name).bulkWrite(ops, { ordered: false });
    summary[key] = ops.length;
  }
  return summary;
}

module.exports = { exportBackup, importBackup };
