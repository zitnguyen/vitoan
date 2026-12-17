const express = require("express");
const { uploadImage } = require("../controllers/uploadController");
const { protect, authorize } = require("../middleware/authMiddleware");
const { imageUpload } = require("../middleware/uploadImage");

const router = express.Router();

router.post("/image", protect, authorize("Manager"), imageUpload, uploadImage);

module.exports = router;
