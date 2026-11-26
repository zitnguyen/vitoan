const mongoose = require("mongoose");

const arenaSettlementSchema = new mongoose.Schema(
  {
    weekKey: { type: String, required: true },
    grade: { type: mongoose.Schema.Types.ObjectId, ref: "Grade" },
    skipped: { type: Boolean, default: false },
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
