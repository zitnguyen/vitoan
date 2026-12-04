const express = require("express");
const { tree, bulk, list, listByLesson, aiGenerate, checkAnswer, create, update, remove, importMany, exportQuestions } = require("../controllers/questionController");
const { getHint } = require("../controllers/hintController");
const { protect, optionalAuth, authorize } = require("../middleware/authMiddleware");
const { checkAnswerLimiter } = require("../middleware/rateLimiters");

const router = express.Router();

router.get("/", protect, authorize("Manager"), list);
router.get("/tree", protect, authorize("Manager"), tree);
router.get("/export", protect, authorize("Manager"), exportQuestions);
router.post("/bulk", protect, authorize("Manager"), bulk);
router.get("/lesson/:lessonId", optionalAuth, listByLesson);
router.post("/:id/check", optionalAuth, checkAnswerLimiter, checkAnswer);
router.post("/:id/hint", optionalAuth, getHint);
router.post("/ai-generate", protect, authorize("Manager"), aiGenerate);
router.post("/import", protect, authorize("Manager"), importMany);
router.post("/", protect, authorize("Manager"), create);
router.put("/:id", protect, authorize("Manager"), update);
router.delete("/:id", protect, authorize("Manager"), remove);

module.exports = router;
