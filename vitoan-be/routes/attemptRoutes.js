const express = require("express");
const {
  submit,
  submitGuest,
  getOne,
  myHistory,
  practiceSummary,
  completedLessons,
  lessonStatus,
  stats,
  getProgress,
  saveProgress,
  clearProgress,
  myProgressList,
  myWeakKnowledge,
  myWeakReview,
  getLearning,
  saveLearning,
  getRecord,
  aiReview,
  historyReview,
} = require("../controllers/attemptController");
const { protect, authorize } = require("../middleware/authMiddleware");
const { guestLimiter } = require("../middleware/rateLimiters");

const router = express.Router();

router.post("/guest", guestLimiter, submitGuest);
router.post("/", protect, authorize("Student"), submit);
router.get("/me", protect, authorize("Student"), myHistory);
router.get("/practice-summary", protect, authorize("Student"), practiceSummary);
router.get("/practice-summary/ai-review", protect, authorize("Student"), historyReview);
router.get("/completed-lessons", protect, authorize("Student"), completedLessons);
router.get("/lesson-status", protect, authorize("Student"), lessonStatus);
router.get("/stats", protect, authorize("Student"), stats);
router.get("/record", protect, authorize("Student"), getRecord);
router.get("/learning", protect, authorize("Student"), getLearning);
router.put("/learning", protect, authorize("Student"), saveLearning);
router.get("/weak-knowledge", protect, authorize("Student"), myWeakKnowledge);
router.get("/weak-knowledge/ai-review", protect, authorize("Student"), myWeakReview);
router.get("/progress", protect, authorize("Student"), getProgress);
router.put("/progress", protect, authorize("Student"), saveProgress);
router.delete("/progress", protect, authorize("Student"), clearProgress);
router.get("/progress/me", protect, authorize("Student"), myProgressList);
router.get("/:id", protect, getOne);
router.post("/:id/ai-review", protect, authorize("Student"), aiReview);

module.exports = router;
