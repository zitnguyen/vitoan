const mongoose = require("mongoose");

const lessonProgressSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    lesson: { type: mongoose.Schema.Types.ObjectId, ref: "Lesson", required: true },
    videoBuckets: { type: [Number], default: [] },
    videoPosition: { type: Number, default: 0 }, // vị trí đang xem dở, để lần sau phát tiếp
    videoDuration: { type: Number, default: 0 },
    videoSeconds: { type: Number, default: 0 },
    videoDone: { type: Boolean, default: false },
    theoryDone: { type: Boolean, default: false },
    adminCompleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

lessonProgressSchema.index({ student: 1, lesson: 1 }, { unique: true });

module.exports = mongoose.model("LessonProgress", lessonProgressSchema);
