const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

// Chạy các bước cập nhật dữ liệu (migration) trong thư mục /migrations, mỗi file đúng MỘT lần.
// File đã chạy được ghi vào collection "migrations" → khởi động lại server không chạy lại.
// Mỗi file export: { description, up: async () => { ... } } — có thể trả về một chuỗi tóm tắt kết quả.
const Migration =
  mongoose.models.Migration ||
  mongoose.model(
    "Migration",
    new mongoose.Schema(
      {
        name: { type: String, required: true, unique: true },
        description: String,
        result: String,
        ranAt: { type: Date, default: Date.now },
        ms: Number,
      },
      { collection: "migrations" }
    )
  );

const DIR = path.join(__dirname, "..", "migrations");

async function runMigrations() {
  if (!fs.existsSync(DIR)) return;
  const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".js")).sort();
  const done = new Set((await Migration.find().select("name").lean()).map((m) => m.name));
  for (const file of files) {
    if (done.has(file)) continue;
    const mod = require(path.join(DIR, file));
    const t = Date.now();
    console.log(`[migration] Đang chạy ${file}…`);
    try {
      const result = await mod.up();
      await Migration.create({ name: file, description: mod.description || "", result: String(result ?? ""), ms: Date.now() - t });
      console.log(`[migration] Xong ${file} (${Date.now() - t} ms)${result ? `: ${result}` : ""}`);
    } catch (err) {
      // Dừng ở bước lỗi, các bước sau chờ lần khởi động tới (sửa lỗi rồi khởi động lại).
      console.error(`[migration] LỖI ở ${file}:`, err);
      return;
    }
  }
}

module.exports = { runMigrations };
