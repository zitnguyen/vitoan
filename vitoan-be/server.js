require("dotenv").config();
const mongoose = require("mongoose");
const app = require("./app");
const seedAdmin = require("./scripts/seedAdmin");

const PORT = process.env.PORT || 9002;

async function start() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log("[vitoan-be] Đã kết nối MongoDB");
  await seedAdmin();
  // Tác vụ định kỳ của Đấu trường: dọn thách đấu quá hạn, tự chốt giải đấu tuần.
  require("./utils/arenaJobs").startArenaJobs();
  app.listen(PORT, () => {
    console.log(`[vitoan-be] Server đang chạy tại port ${PORT}`);
  });
  // Cập nhật dữ liệu theo từng bước trong /migrations (mỗi bước chạy đúng một lần), chạy nền sau khi server đã mở.
  require("./utils/migrations")
    .runMigrations()
    .catch((err) => console.error("[migration] lỗi:", err));
}

start().catch((err) => {
  console.error("[vitoan-be] Lỗi khởi động server:", err);
  process.exit(1);
});
