const mongoose = require("mongoose");

// Kết quả chốt giải đấu tuần cho MỘT lớp (mỗi lớp, mỗi tuần chốt đúng một lần) + danh sách người đoạt giải.
const arenaSettlementSchema = new mongoose.Schema(
  {
    weekKey: { type: String, required: true }, // ngày Thứ Hai của tuần, giờ Việt Nam (YYYY-MM-DD)
    grade: { type: mongoose.Schema.Types.ObjectId, ref: "Grade" },
    skipped: { type: Boolean, default: false }, // tuần đó admin tắt giải → không trao thưởng
    winners: [
      {
        student: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        subject: { type: mongoose.Schema.Types.ObjectId, ref: "Subject" },
        rank: Number,
        reward: Number,
        score: Number,
        totalQuestions: Number,
        durationSeconds: Number,
      },
    ],
  },
  { timestamps: true }
);

arenaSettlementSchema.index({ weekKey: 1, grade: 1 }, { unique: true });

module.exports = mongoose.model("ArenaSettlement", arenaSettlementSchema);
