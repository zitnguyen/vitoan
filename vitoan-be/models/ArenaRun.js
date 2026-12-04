const mongoose = require("mongoose");

const runAnswerSchema = new mongoose.Schema(
  {
    question: { type: mongoose.Schema.Types.ObjectId, ref: "Question", required: true },
    selectedIndex: { type: Number, default: -1 }, // -1 = hết giờ / bỏ qua
    correct: { type: Boolean, required: true }, // [ĐT] đúng/sai, do server chấm
    ms: { type: Number, default: 0 }, // [ĐT] thời gian trả lời (mili giây)
  },
  { _id: false }
);

const arenaRunSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    grade: { type: mongoose.Schema.Types.ObjectId, ref: "Grade", required: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: "Subject", required: true },
    mode: { type: String, enum: ["solo", "duel"], default: "solo" },
    status: { type: String, enum: ["playing", "done"], default: "done" }, // [ĐT] playing = đang chơi, done = đã xong
    challenge: { type: mongoose.Schema.Types.ObjectId, ref: "ArenaChallenge" },
    questions: [{ type: mongoose.Schema.Types.ObjectId, ref: "Question" }], // [ĐT] 10 mã câu của lượt (nội dung ở bảng questions)
    answers: { type: [runAnswerSchema], default: [] }, // [ĐT] các câu đã trả lời
    lifelineUsed: { type: Boolean, default: false }, // [ĐT] đã dùng 50:50 chưa
    score: { type: Number, default: 0 },
    totalQuestions: { type: Number, default: 10 },
    durationSeconds: { type: Number, default: 0 },
    maxCombo: { type: Number, default: 0 },
    rating: { type: Number },
    finishedAt: { type: Date },
  },
  { timestamps: true }
);

arenaRunSchema.index({ grade: 1, subject: 1, score: -1, durationSeconds: 1 });
arenaRunSchema.index({ student: 1, createdAt: -1 });

module.exports = mongoose.model("ArenaRun", arenaRunSchema);
