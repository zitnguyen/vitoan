// Controller đọc chữ thành tiếng: nhận request → gọi aiAssistService → trả file mp3.
const aiAssistService = require("../services/aiAssistService");
const handle = require("../utils/asyncHandler");

// GET /tts?text=
const speak = handle(async (req, res) => {
  const audio = await aiAssistService.speech(req.query.text);
  res.set("Content-Type", "audio/mpeg");
  res.set("Cache-Control", "public, max-age=86400"); // trình duyệt giữ 1 ngày
  res.send(audio);
});

module.exports = { speak };
