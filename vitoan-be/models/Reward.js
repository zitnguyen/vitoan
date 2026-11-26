const mongoose = require("mongoose");

const rewardSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    costPoints: { type: Number, required: true, min: 1 },
    icon: { type: String, default: "gift" },
    type: { type: String, enum: ["frame", "avatar", "title", "name_color", "vip", "other"], default: "other" },
    value: { type: String, default: "" },
    // Số ngày hiệu lực (chỉ dùng cho vip).
    durationDays: { type: Number, default: 0 },
    // -1 = không giới hạn số lượng đổi.
    stock: { type: Number, default: -1 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Reward", rewardSchema);
