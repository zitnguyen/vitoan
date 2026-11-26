const mongoose = require("mongoose");

// Cấu hình Đấu trường (chỉ có một bản ghi, key = "main"). Admin chỉnh ở trang Quản trị → Đấu trường.
const arenaConfigSchema = new mongoose.Schema(
  {
    key: { type: String, default: "main", unique: true },
    // --- Thách đấu bạn ---
    challengeHours: { type: Number, default: 24, min: 1, max: 72 }, // bạn được mời có bao lâu để nhận lời
    playMinutes: { type: Number, default: 15, min: 5, max: 60 }, // đã nhận lời thì phải chơi xong trong bấy nhiêu phút
    maxPending: { type: Number, default: 3, min: 1, max: 10 }, // số lời mời đang chờ tối đa của một bạn
    declineCooldownHours: { type: Number, default: 12, min: 0, max: 72 }, // bị từ chối thì sau bao lâu mới được mời lại
    // --- Điểm thưởng ---
    dailyPaidRuns: { type: Number, default: 5, min: 0, max: 50 }, // số lượt mỗi ngày được quy đổi ra điểm thưởng
    // --- Giải đấu tuần ---
    weeklyEnabled: { type: Boolean, default: true },
    weeklyRewards: { type: [Number], default: [200, 120, 60] }, // điểm thưởng hạng 1, 2, 3
    weeklyMinRuns: { type: Number, default: 1, min: 1, max: 20 }, // phải thi ít nhất bấy nhiêu lượt trong tuần mới được xét giải
    // --- Đề thi đấu trường (10 câu) ---
    mixEasy: { type: Number, default: 4, min: 0, max: 10 }, // số câu dễ / trung bình / khó trong một đề
    mixMedium: { type: Number, default: 4, min: 0, max: 10 },
    mixHard: { type: Number, default: 2, min: 0, max: 10 },
    includeListening: { type: Boolean, default: false }, // có dùng câu "nghe rồi chọn" không (thi tính giờ nên mặc định tắt)
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("ArenaConfig", arenaConfigSchema);
