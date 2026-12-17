const Notification = require("../models/Notification");
const { pushToUser } = require("../services/arena/realtimeBus");

// Tạo thông báo cho học sinh; lỗi thông báo không được làm hỏng luồng chính.
async function notify(userId, data) {
  try {
    await Notification.create({ user: userId, ...data });
    pushToUser(userId, "arena:changed", { title: data.title }); // đang mở Đấu trường thì cập nhật ngay
  } catch (err) {
    console.error("notify lỗi:", err.message);
  }
}

module.exports = { notify };
