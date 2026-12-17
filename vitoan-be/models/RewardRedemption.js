const mongoose = require("mongoose");

const rewardRedemptionSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    reward: { type: mongoose.Schema.Types.ObjectId, ref: "Reward", required: true },
    pointsSpent: { type: Number, required: true },
    status: { type: String, enum: ["pending", "done", "cancelled"], default: "done" },
    note: { type: String, default: "" },
    refunded: { type: Boolean, default: false },
    // Đồ trang trí chỉ mua 1 lần: đánh dấu để index unique chặn bấm đổi liên tiếp.
    once: { type: Boolean },
  },
  { timestamps: true }
);

rewardRedemptionSchema.index({ student: 1, createdAt: -1 });
rewardRedemptionSchema.index({ student: 1, reward: 1 }, { unique: true, partialFilterExpression: { once: true } });

module.exports = mongoose.model("RewardRedemption", rewardRedemptionSchema);
