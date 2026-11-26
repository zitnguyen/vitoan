const mongoose = require("mongoose");

const reviewLogSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    question: { type: mongoose.Schema.Types.ObjectId, ref: "Question", required: true },
    correct: { type: Boolean, required: true },
    paid: { type: Boolean, default: false }, // lượt này có được cộng điểm thưởng không
  },
  { timestamps: true }
);

reviewLogSchema.index({ student: 1, createdAt: -1 });
reviewLogSchema.index({ student: 1, question: 1, createdAt: -1 });

module.exports = mongoose.model("ReviewLog", reviewLogSchema);
