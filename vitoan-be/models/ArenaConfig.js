const mongoose = require("mongoose");

const arenaConfigSchema = new mongoose.Schema(
  {
    key: { type: String, default: "main", unique: true },
    // --- Thách đấu bạn ---
    challengeHours: { type: Number, default: 24, min: 1, max: 72 }, // bạn được mời có bao lâu để nhận lời
    playMinutes: { type: Number, default: 15, min: 5, max: 60 },
    maxPending: { type: Number, default: 3, min: 1, max: 10 }, // số lời mời đang chờ tối đa của một bạn
    declineCooldownHours: { type: Number, default: 12, min: 0, max: 72 },
    // --- Điểm thưởng ---
    dailyPaidRuns: { type: Number, default: 5, min: 0, max: 50 },
    // --- Giải đấu tuần ---
    weeklyEnabled: { type: Boolean, default: true },
    weeklyRewards: { type: [Number], default: [200, 120, 60] }, // điểm thưởng hạng 1, 2, 3
    weeklyMinRuns: { type: Number, default: 1, min: 1, max: 20 },
    // --- Đề thi đấu trường (10 câu) ---
    mixEasy: { type: Number, default: 4, min: 0, max: 10 },
    mixMedium: { type: Number, default: 4, min: 0, max: 10 },
    mixHard: { type: Number, default: 2, min: 0, max: 10 },
    includeListening: { type: Boolean, default: false },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("ArenaConfig", arenaConfigSchema);
