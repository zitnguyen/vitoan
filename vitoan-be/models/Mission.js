const mongoose = require("mongoose");

const missionSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    type: { type: String, enum: ["daily", "weekly"], required: true },
    goalType: {
      type: String,
      enum: ["attempts_count", "lessons_completed", "perfect_score", "checkin_days", "tests_completed", "correct_answers"],
      required: true,
    },
    goalValue: { type: Number, required: true, min: 1 },
    rewardPoints: { type: Number, required: true, min: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Mission", missionSchema);
