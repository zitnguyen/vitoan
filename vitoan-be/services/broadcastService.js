// ============================================================================
// THÔNG BÁO CHUNG (admin gửi cho cả trường hoặc một lớp).
// Mỗi học sinh nhận một bản ghi Notification; Broadcast lưu lịch sử đã gửi.
// ============================================================================
const Broadcast = require("../models/Broadcast");
const Notification = require("../models/Notification");
const User = require("../models/User");
const { badRequest } = require("../utils/httpError");

const ICON_KEYS = ["megaphone", "party", "gift", "books", "swords", "star", "trophy", "clock"];
const HISTORY_LIMIT = 50;
const BODY_MAX = 500;
const LINK_MAX = 200;

const listBroadcasts = () => Broadcast.find().sort({ createdAt: -1 }).limit(HISTORY_LIMIT).populate("grade", "name").lean();

async function sendBroadcast(sender, input) {
  const title = String(input.title || "").trim();
  if (!title) throw badRequest("Nhập tiêu đề thông báo");
  const body = String(input.body || "").trim().slice(0, BODY_MAX);
  const icon = ICON_KEYS.includes(input.icon) ? input.icon : "megaphone";
  let link = String(input.link || "").trim();
  if (link && !link.startsWith("/")) throw badRequest("Liên kết phải là đường dẫn trong web, bắt đầu bằng “/” (vd /dau-truong)");
  link = link.slice(0, LINK_MAX);

  const filter = { role: "Student", isActive: { $ne: false } };
  if (input.grade) filter.grade = input.grade;
  const ids = await User.find(filter).distinct("_id");
  if (!ids.length) throw badRequest("Không có học sinh nào trong nhóm này");
  await Notification.insertMany(ids.map((user) => ({ user, type: "broadcast", icon, title, body, link })));
  return Broadcast.create({ title, body, icon, link, grade: input.grade || undefined, recipients: ids.length, sentBy: sender._id });
}

module.exports = { listBroadcasts, sendBroadcast };
