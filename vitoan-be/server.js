require("dotenv").config();
const mongoose = require("mongoose");
const app = require("./app");
const seedAdmin = require("./scripts/seedAdmin");

const PORT = process.env.PORT || 9002;

async function start() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log("[vitoan-be] Đã kết nối MongoDB");
  await seedAdmin();
  // Tác vụ định kỳ của Đấu trường: dọn thách đấu quá hạn.
  require("./services/arena/arenaJobs").startArenaJobs();
  const server = app.listen(PORT, () => {
    console.log(`[vitoan-be] Server đang chạy tại port ${PORT}`);
  });
  // Đấu trực tuyến thời gian thực (WebSocket) dùng chung cổng với API.
  require("./services/arena/liveRealtime").attach(server);
  require("./utils/migrations")
    .runMigrations()
    .catch((err) => console.error("[migration] lỗi:", err));
}

start().catch((err) => {
  console.error("[vitoan-be] Lỗi khởi động server:", err);
  process.exit(1);
});
