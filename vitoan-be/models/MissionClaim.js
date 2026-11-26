const mongoose = require("mongoose");

const missionClaimSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    mission: { type: mongoose.Schema.Types.ObjectId, ref: "Mission", required: true },
    periodKey: { type: String, required: true },
    rewardPoints: { type: Number, required: true },
  },
  { timestamps: true }
);

missionClaimSchema.index({ student: 1, mission: 1, periodKey: 1 }, { unique: true });

module.exports = mongoose.model("MissionClaim", missionClaimSchema);
