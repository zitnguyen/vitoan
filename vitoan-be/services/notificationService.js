// ============================================================================
// CHUÔNG THÔNG BÁO: thông báo đã lưu + nhắc nhở tính tại chỗ (giữ chuỗi).
// ============================================================================
const Notification = require("../models/Notification");
const Attempt = require("../models/Attempt");
const { todayStart } = require("../utils/vnDate");
const { computeStreak } = require("./badgeService");

const LIST_LIMIT = 20;

// Nhắc nhở không lưu DB, tính mỗi lần mở chuông.
async function liveReminders(user) {
  const out = [];
  const [streak, today] = await Promise.all([
    computeStreak(user._id),
    Attempt.countDocuments({ student: user._id, createdAt: { $gte: todayStart() } }),
  ]);
  if (streak >= 2 && today === 0) {
    out.push({ _id: "live-streak", live: true, icon: "fire", title: `Giữ chuỗi ${streak} ngày học`, body: "Hôm nay em chưa luyện tập bài nào.", link: "/" });
  }
  return out;
}

async function listNotifications(user) {
  const [stored, unreadStored, live] = await Promise.all([
    Notification.find({ user: user._id }).sort({ createdAt: -1 }).limit(LIST_LIMIT).lean(),
    Notification.countDocuments({ user: user._id, readAt: { $exists: false } }),
    liveReminders(user),
  ]);
  return { items: [...live, ...stored.map((n) => ({ ...n, read: !!n.readAt }))], unread: unreadStored + live.length };
}

async function markRead(userId, id) {
  await Notification.updateOne({ _id: id, user: userId }, { $set: { readAt: new Date() } });
  return null;
}

async function markAllRead(userId) {
  await Notification.updateMany({ user: userId, readAt: { $exists: false } }, { $set: { readAt: new Date() } });
  return null;
}

module.exports = { listNotifications, markRead, markAllRead };
