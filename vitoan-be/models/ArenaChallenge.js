const mongoose = require("mongoose");

const arenaChallengeSchema = new mongoose.Schema(
  {
    creator: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    opponent: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    grade: { type: mongoose.Schema.Types.ObjectId, ref: "Grade", required: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: "Subject", required: true },
    questions: [{ type: mongoose.Schema.Types.ObjectId, ref: "Question" }],
    creatorRun: { type: mongoose.Schema.Types.ObjectId, ref: "ArenaRun" },
    opponentRun: { type: mongoose.Schema.Types.ObjectId, ref: "ArenaRun" },
    status: { type: String, enum: ["waiting", "open", "accepted", "done", "declined", "expired", "cancelled"], default: "waiting" },
    winner: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    draw: { type: Boolean, default: false },
    // Kết thúc vì một bên bỏ dở (không chơi xong trong thời gian quy định).
    forfeit: { type: Boolean, default: false },
    // Vì sao bỏ dở: left = bấm Thoát, disconnect = mất kết nối, idle = ngừng chơi quá lâu, timeout = không chơi xong đúng hạn, absent = không vào phòng.
    forfeitReason: { type: String, enum: ["left", "disconnect", "idle", "timeout", "absent"] },
    // Thách cả lớp: những bạn đã bấm "Bỏ qua" thì không thấy lời mời này nữa.
    skippedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    acceptedAt: { type: Date },
    respondedAt: { type: Date }, // lúc từ chối / huỷ / hết hạn
    live: { type: Boolean, default: false },
    realtime: { type: Boolean, default: false }, // đấu trực tuyến thời gian thực: cùng một câu, ai nhanh thì được điểm
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

arenaChallengeSchema.index({ status: 1, opponent: 1, expiresAt: 1 });
arenaChallengeSchema.index({ status: 1, expiresAt: 1 });

module.exports = mongoose.model("ArenaChallenge", arenaChallengeSchema);
