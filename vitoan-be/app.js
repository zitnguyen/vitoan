const path = require("path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const cookieParser = require("cookie-parser");
const mongoSanitizeExpress5 = require("./middleware/mongoSanitizeExpress5");
const hpp = require("hpp");

const { getAllowedOrigins } = require("./config/corsOrigins");
const errorHandler = require("./middleware/errorHandler");
const { apiLimiter, authLimiter, AUTH_PATHS, otpSendLimiter, OTP_SEND_PATHS } = require("./middleware/rateLimiters");

const authRoutes = require("./routes/authRoutes");
const gradeRoutes = require("./routes/gradeRoutes");
const subjectRoutes = require("./routes/subjectRoutes");
const chapterRoutes = require("./routes/chapterRoutes");
const lessonRoutes = require("./routes/lessonRoutes");
const questionRoutes = require("./routes/questionRoutes");
const attemptRoutes = require("./routes/attemptRoutes");
const reviewContentRoutes = require("./routes/reviewContentRoutes");
const badgeRoutes = require("./routes/badgeRoutes");
const userRoutes = require("./routes/userRoutes");
const practiceSetRoutes = require("./routes/practiceSetRoutes");
const testRoutes = require("./routes/testRoutes");
const testAttemptRoutes = require("./routes/testAttemptRoutes");
const adminStatsRoutes = require("./routes/adminStatsRoutes");
const arenaRoutes = require("./routes/arenaRoutes");
const reviewSessionRoutes = require("./routes/reviewSessionRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const commentRoutes = require("./routes/commentRoutes");
const ttsRoutes = require("./routes/ttsRoutes");
const missionRoutes = require("./routes/missionRoutes");
const checkinRoutes = require("./routes/checkinRoutes");
const rewardRoutes = require("./routes/rewardRoutes");
const chatRoutes = require("./routes/chatRoutes");
const uploadRoutes = require("./routes/uploadRoutes");
const articleRoutes = require("./routes/articleRoutes");

const app = express();
// Chạy sau nginx (VPS): lấy IP thật từ X-Forwarded-For để giới hạn lượt gọi theo từng người dùng.
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || 1);

app.use((req, res, next) => {
  req.requestId = Math.random().toString(36).slice(2);
  next();
});

const allowedOrigins = getAllowedOrigins();
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Không được phép bởi CORS"));
    },
    credentials: true,
  })
);
app.use(helmet());
app.use(compression());

app.use("/api", apiLimiter);
app.use(AUTH_PATHS, authLimiter);
app.use(OTP_SEND_PATHS, otpSendLimiter);

const smallJson = express.json({ limit: "2mb" });
const bigJson = express.json({ limit: "30mb" }); // riêng cho khôi phục sao lưu
const BIG_JSON_PATHS = ["/api/admin/restore", "/api/questions/import", "/api/lessons/import", "/api/practice-sets/import"]; // nhập Excel nhiều dòng
app.use((req, res, next) => (BIG_JSON_PATHS.includes(req.path) ? bigJson(req, res, next) : smallJson(req, res, next)));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(mongoSanitizeExpress5());
app.use(hpp());

app.use(
  "/uploads",
  express.static(path.join(__dirname, "uploads"), {
    setHeaders(res) {
      res.set("Cross-Origin-Resource-Policy", "cross-origin");
    },
  })
);

app.use("/api/auth", authRoutes);
app.use("/api/grades", gradeRoutes);
app.use("/api/subjects", subjectRoutes);
app.use("/api/chapters", chapterRoutes);
app.use("/api/lessons", lessonRoutes);
app.use("/api/questions", questionRoutes);
app.use("/api/attempts", attemptRoutes);
app.use("/api/review-content", reviewContentRoutes);
app.use("/api/badges", badgeRoutes);
app.use("/api/users", userRoutes);
app.use("/api/practice-sets", practiceSetRoutes);
app.use("/api/tests", testRoutes);
app.use("/api/test-attempts", testAttemptRoutes);
app.use("/api/admin", adminStatsRoutes);
app.use("/api/arena", arenaRoutes);
app.use("/api/practice-review", reviewSessionRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/comments", commentRoutes);
app.use("/api/tts", ttsRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/articles", articleRoutes);
app.use("/api/missions", missionRoutes);
app.use("/api/checkin", checkinRoutes);
app.use("/api/rewards", rewardRoutes);
app.use("/api/conversations", chatRoutes);

app.get("/api/health", (req, res) => {
  res.json({ success: true, data: { status: "ok" } });
});

app.use((req, res) => {
  res.status(404).json({ success: false, message: "Không tìm thấy tài nguyên" });
});

app.use(errorHandler);

module.exports = app;
