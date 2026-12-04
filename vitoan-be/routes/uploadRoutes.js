const express = require("express");
const { uploadImage, aiImage } = require("../controllers/uploadController");
const { protect, authorize } = require("../middleware/authMiddleware");
const { imageUpload } = require("../middleware/uploadImage");

const router = express.Router();

router.post("/image", protect, authorize("Manager"), imageUpload, uploadImage);
router.post("/ai-image", protect, authorize("Manager"), aiImage);

module.exports = router;
