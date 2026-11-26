const mongoose = require("mongoose");

// Thông báo lưu sẵn (thách đấu, kết quả trận, giải đấu tuần…). Các nhắc nhở tính theo thời điểm
// (giữ chuỗi ngày học, nhiệm vụ chờ nhận thưởng) được sinh tại lúc xem, không lưu ở đây.
const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, default: "info" },
    // Khoá icon (bell, swords, trophy, medal, gift, megaphone…); frontend tự vẽ icon. Dữ liệu cũ có thể còn emoji.
    icon: { type: String, default: "bell" },
    title: { type: String, required: true },
    body: { type: String, default: "" },
    link: { type: String, default: "" },
    // Số liệu đi kèm (tỉ số trận, đối thủ, môn…) để hiện thẻ chi tiết.
    meta: { type: mongoose.Schema.Types.Mixed },
    readAt: { type: Date },
  },
  { timestamps: true }
);

notificationSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);
