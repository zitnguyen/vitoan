// Chuyển thông báo cũ sang định dạng mới: icon emoji → khoá icon; thông báo kết quả trận cũ
// ("X đã thắng trận thách đấu" + "Tỉ số a – b câu đúng.") → câu rõ ràng + bảng tỉ số (meta).
// Chạy 1 lần:  cd vitoan-be && node scripts/migrateNotifications.js
require("dotenv").config();
const mongoose = require("mongoose");
const Notification = require("../../models/Notification");
const Broadcast = require("../../models/Broadcast");
const { duelResult } = require("../../services/arena/arenaNotices");

const ICON_KEY = { "⚔️": "swords", "⚔": "swords", "🏆": "trophy", "🤝": "draw", "💪": "lose", "🎁": "gift", "🔥": "fire", "📢": "megaphone", "🎉": "party", "📚": "books", "⭐": "star", "⏰": "clock", "🔔": "bell" };

// Thông báo kết quả cũ luôn gửi cho NGƯỜI THÁCH; "Tỉ số a – b" = điểm người thách (em) – điểm bạn.
function parseOldResult(n) {
  const m = /Tỉ số (\d+) – (\d+)/.exec(n.body || "");
  if (!m) return null;
  const myScore = Number(m[1]);
  const theirScore = Number(m[2]);
  const live = n.type === "arena-live";
  let result;
  let name;
  let t;
  if ((t = /^Hoà với (.+?)( trong trận trực tiếp)?$/.exec(n.title))) {
    result = "draw";
    name = t[1];
  } else if ((t = /^Em đã THẮNG (.+?)( trong trận trực tiếp)?!$/.exec(n.title))) {
    result = "win";
    name = t[1];
  } else if ((t = /^(.+?) (đã thắng trận thách đấu|thắng trận trực tiếp)$/.exec(n.title))) {
    result = "lose";
    name = t[1];
  } else return null;
  return duelResult({ live, result, opponentName: name, myScore, theirScore, total: 10, ratingGain: result === "draw" ? 10 : result === "win" ? 30 : 5 });
}

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  let changed = 0;
  for (const n of await Notification.find({}).lean()) {
    const set = {};
    if (ICON_KEY[n.icon]) set.icon = ICON_KEY[n.icon];
    if ((n.type === "challenge-result" || n.type === "arena-live") && !n.meta) {
      const fresh = parseOldResult(n);
      if (fresh) Object.assign(set, { icon: fresh.icon, title: fresh.title, body: fresh.body, meta: fresh.meta });
    }
    if (n.type === "weekly-prize") {
      const m = /hạng (\d+)/.exec(n.title || "");
      if (m) set.title = `Hạng ${m[1]} giải đấu tuần`;
      set.body = (n.body || "").replace("đã vào ví", "đã được cộng vào ví");
    }
    if (n.type === "gift" && n.link === "/doi-diem") set.link = "/doi-qua";
    if (Object.keys(set).length) {
      await Notification.updateOne({ _id: n._id }, { $set: set });
      changed += 1;
    }
  }
  for (const [emoji, key] of Object.entries(ICON_KEY)) await Broadcast.updateMany({ icon: emoji }, { $set: { icon: key } });
  console.log(`Đã cập nhật ${changed} thông báo.`);
  await mongoose.disconnect();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
