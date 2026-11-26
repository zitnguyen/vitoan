const mongoose = require("mongoose");

// Thách đấu bất đồng bộ: người thách chơi trước một bộ 10 câu cố định, bạn nhận thách chơi đúng bộ đó,
// ai nhiều câu đúng hơn (bằng điểm thì nhanh hơn) thắng. opponent rỗng = thách cả lớp (ai nhận trước thì đấu).
//
// Vòng đời (status):
//   waiting   → người thách đang chơi lượt của mình (quá 1 giờ chưa xong thì tự xoá)
//   open      → đã gửi lời mời, chờ bạn nhận; hết expiresAt (mặc định 24 giờ) → expired
//   accepted  → bạn đã nhận và đang chơi; phải xong trước expiresAt (mặc định 15 phút) nếu không → thua do bỏ dở
//   done      → có kết quả (winner / draw)
//   declined  → bạn được mời từ chối
//   expired   → hết hạn mà chưa ai nhận
//   cancelled → người thách tự rút lời mời
// Trận trực tiếp (live = true) chỉ dùng waiting → accepted → done (hoặc expired nếu cả hai bỏ dở).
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
    // Thách cả lớp: những bạn đã bấm "Bỏ qua" thì không thấy lời mời này nữa.
    skippedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    acceptedAt: { type: Date },
    respondedAt: { type: Date }, // lúc từ chối / huỷ / hết hạn
    // Trận đấu trực tiếp: hai bạn chơi CÙNG LÚC, thấy tiến độ của nhau theo thời gian thực.
    live: { type: Boolean, default: false },
    // Hạn của bước hiện tại: waiting = hạn chơi lượt đầu, open = hạn nhận lời, accepted = hạn chơi xong.
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

arenaChallengeSchema.index({ status: 1, opponent: 1, expiresAt: 1 });
arenaChallengeSchema.index({ status: 1, expiresAt: 1 });

module.exports = mongoose.model("ArenaChallenge", arenaChallengeSchema);
