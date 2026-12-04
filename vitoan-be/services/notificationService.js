// ============================================================================
// CHUÔNG THÔNG BÁO: thông báo đã lưu + nhắc nhở tính tại chỗ (giữ chuỗi, nhiệm vụ chờ nhận).
// ============================================================================
const Notification = require("../models/Notification");
const Mission = require("../models/Mission");
const MissionClaim = require("../models/MissionClaim");
const Attempt = require("../models/Attempt");
const { todayStart } = require("../utils/vnDate");
const { getPeriodRange, computeMissionProgress } = require("./missionService");
const { computeStreak } = require("./badgeService");

const LIST_LIMIT = 20;

// Nhắc nhở không lưu DB, tính mỗi lần mở chuông.
async function liveReminders(user) {
  const out = [];
  const now = new Date();
  const [streak, today] = await Promise.all([
    computeStreak(user._id),
    Attempt.countDocuments({ student: user._id, createdAt: { $gte: todayStart() } }),
  ]);
  if (streak >= 2 && today === 0) {
    out.push({ _id: "live-streak", live: true, icon: "fire", title: `Giữ chuỗi ${streak} ngày học`, body: "Hôm nay em chưa luyện tập bài nào.", link: "/" });
  }
  const missions = await Mission.find({ isActive: true }).lean();
  let ready = 0;
  for (const m of missions) {
    const { periodKey } = getPeriodRange(m.type, now);
    const [progress, claimed] = await Promise.all([computeMissionProgress(user._id, m, now), MissionClaim.exists({ student: user._id, mission: m._id, periodKey })]);
    if (progress >= m.goalValue && !claimed) ready += 1;
  }
  if (ready > 0) out.push({ _id: "live-missions", live: true, icon: "gift", title: `${ready} nhiệm vụ chờ nhận thưởng`, body: "Vào trang Nhiệm vụ để nhận điểm thưởng.", link: "/nhiem-vu" });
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
