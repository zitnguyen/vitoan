const express = require("express");
const { overview, classmates, startRun, createChallenge, declineChallenge, cancelChallenge, answer, fifty, finish, liveQueue, liveStatus, liveCancel, history, runDetail } = require("../controllers/arena");
const { protect, authorize } = require("../middleware/authMiddleware");

const router = express.Router();
router.use(protect, authorize("Student"));

router.get("/overview", overview);
router.get("/classmates", classmates);
router.get("/history", history);
router.post("/runs", startRun);
router.get("/runs/:id", runDetail);
router.post("/runs/:id/answer", answer);
router.post("/runs/:id/fifty", fifty);
router.post("/runs/:id/finish", finish);
router.post("/challenges", createChallenge);
router.post("/challenges/:id/decline", declineChallenge);
router.delete("/challenges/:id", cancelChallenge);
router.post("/live", liveQueue);
router.get("/live/:id", liveStatus);
router.delete("/live/:id", liveCancel);

module.exports = router;
