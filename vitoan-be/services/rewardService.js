// ============================================================================
// ĐỔI QUÀ & TỦ ĐỒ
// ============================================================================
const Reward = require("../models/Reward");
const RewardRedemption = require("../models/RewardRedemption");
const User = require("../models/User");
const { badRequest, forbidden, notFound } = require("../utils/httpError");
const { isStaff } = require("../utils/rbac");
const Notification = require("../models/Notification");
const { escapeRegExp } = require("../utils/regex");

const ADMIN_PAGE = 20; // số dòng mỗi trang ở bảng quản trị
const REDEMPTION_STATUSES = ["pending", "done", "cancelled"];

const COSMETIC_TYPES = ["frame", "avatar", "title", "name_color"]; // đồ trang trí: mỗi món chỉ mua 1 lần
const DEFAULT_VIP_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

const avatarFromStyle = (style, user) =>
  `https://api.dicebear.com/9.x/${encodeURIComponent(style)}/svg?seed=${encodeURIComponent(user.username || String(user._id))}`;

// Phần thông tin trang trí trả về cho giao diện.
const publicCosmetics = (user) => ({
  points: user.points || 0,
  avatarUrl: user.avatarUrl || "",
  equippedFrame: user.equippedFrame || "",
  equippedTitle: user.equippedTitle || "",
  nameColor: user.nameColor || "",
  vipUntil: user.vipUntil || null,
});

// Trang bị một món đồ trang trí lên hồ sơ.
function applyReward(user, reward) {
  if (reward.type === "frame") user.equippedFrame = reward.value;
  else if (reward.type === "title") user.equippedTitle = reward.value;
  else if (reward.type === "name_color") user.nameColor = reward.value;
  else if (reward.type === "avatar") user.avatarUrl = avatarFromStyle(reward.value, user);
  else return false;
  return true;
}

const ownedRewardIds = async (studentId) => new Set((await RewardRedemption.distinct("reward", { student: studentId })).map(String));

// Danh sách quà; học sinh thì đánh dấu món đồ trang trí đã có.
async function listRewards(user) {
  const admin = isStaff(user);
  const rewards = await Reward.find(admin ? {} : { isActive: true }).sort({ type: 1, costPoints: 1 });
  const owned = user && !admin ? await ownedRewardIds(user._id) : new Set();
  return rewards.map((r) => ({ ...r.toObject(), owned: COSMETIC_TYPES.includes(r.type) && owned.has(String(r._id)) }));
}

const myRedemptions = (studentId) => RewardRedemption.find({ student: studentId }).populate("reward").sort({ createdAt: -1 });

// Tủ đồ: các món trang trí đã sở hữu + món đang dùng.
async function inventory(studentId) {
  const owned = await ownedRewardIds(studentId);
  const items = await Reward.find({ _id: { $in: [...owned] }, type: { $in: COSMETIC_TYPES } }).sort({ costPoints: 1 });
  const user = await User.findById(studentId);
  return { items, ...publicCosmetics(user) };
}

// Bấm "Đổi quà".
async function redeem(studentId, rewardId) {
  const reward = await Reward.findById(rewardId);
  if (!reward || !reward.isActive) throw notFound("Không tìm thấy phần quà");
  if (reward.stock === 0) throw badRequest("Phần quà này đã hết"); // stock < 0 = không giới hạn
  if (COSMETIC_TYPES.includes(reward.type) && (await RewardRedemption.exists({ student: studentId, reward: reward._id }))) {
    throw badRequest("Em đã có món này rồi, vào Tủ đồ để dùng nhé!");
  }

  // Ba bước "giữ chỗ" nguyên tử, bước sau hỏng thì trả lại bước trước:
  // 1) ghi đơn (đồ trang trí: index unique chặn mua 2 lần), 2) giữ 1 món trong kho, 3) trừ điểm.
  let redemption;
  try {
    redemption = await RewardRedemption.create({
      student: studentId,
      reward: reward._id,
      pointsSpent: reward.costPoints,
      status: reward.type === "other" ? "pending" : "done", // quà hiện vật chờ admin giao
      once: COSMETIC_TYPES.includes(reward.type) || undefined,
    });
  } catch (err) {
    if (err.code === 11000) throw badRequest("Em đã có món này rồi, vào Tủ đồ để dùng nhé!");
    throw err;
  }
  const limited = reward.stock > 0; // stock < 0 = không giới hạn
  if (limited && !(await Reward.findOneAndUpdate({ _id: reward._id, stock: { $gt: 0 } }, { $inc: { stock: -1 } }))) {
    await redemption.deleteOne();
    throw badRequest("Phần quà này đã hết");
  }
  // Chỉ trừ khi điểm ≥ giá, trong cùng một lệnh → bấm 2 lần cùng lúc không bị âm điểm.
  const user = await User.findOneAndUpdate(
    { _id: studentId, points: { $gte: reward.costPoints } },
    { $inc: { points: -reward.costPoints } },
    { returnDocument: "after" },
  );
  if (!user) {
    await redemption.deleteOne();
    if (limited) await Reward.updateOne({ _id: reward._id }, { $inc: { stock: 1 } });
    throw badRequest("Em chưa đủ điểm để đổi phần quà này");
  }

  // Đổi xong dùng luôn; VIP thì cộng dồn thời hạn từ ngày hết hạn cũ.
  if (reward.type === "vip") {
    const base = user.vipUntil && user.vipUntil > new Date() ? user.vipUntil : new Date();
    user.vipUntil = new Date(base.getTime() + (reward.durationDays || DEFAULT_VIP_DAYS) * DAY_MS);
  } else {
    applyReward(user, reward);
  }
  await user.save();
  return { redemption, ...publicCosmetics(user) };
}

// Trang bị / bỏ trang bị một loại đồ. rewardId rỗng = bỏ (về mặc định).
async function equip(studentId, { type, rewardId }) {
  if (!COSMETIC_TYPES.includes(type)) throw badRequest("Loại đồ không hợp lệ");
  const user = await User.findById(studentId);
  if (!rewardId) {
    if (type === "frame") user.equippedFrame = "";
    else if (type === "title") user.equippedTitle = "";
    else if (type === "name_color") user.nameColor = "";
    else if (type === "avatar") user.avatarUrl = undefined;
  } else {
    const reward = await Reward.findById(rewardId);
    if (!reward || reward.type !== type) throw notFound("Không tìm thấy món đồ");
    if (!(await RewardRedemption.exists({ student: studentId, reward: reward._id }))) throw forbidden("Em chưa sở hữu món này");
    applyReward(user, reward);
  }
  await user.save();
  return publicCosmetics(user);
}

// ----- Quản trị -----
const createReward = (body) => Reward.create(body);

async function updateReward(id, body) {
  const reward = await Reward.findByIdAndUpdate(id, body, { returnDocument: "after", runValidators: true });
  if (!reward) throw notFound("Không tìm thấy phần quà");
  return reward;
}

const removeReward = async (id) => {
  await Reward.findByIdAndDelete(id);
  return null;
};

// ----- Quản trị đơn đổi quà -----
async function listRedemptions({ status, kind, q, page: pageInput }) {
  const page = Math.max(1, Number(pageInput) || 1);
  const filter = {};
  if (status) filter.status = status;
  if (kind === "physical") filter.reward = { $in: await Reward.find({ type: "other" }).distinct("_id") };
  if (q) {
    const re = new RegExp(escapeRegExp(q.trim()), "i");
    const users = await User.find({ $or: [{ fullName: re }, { username: re }] }).select("_id").limit(200).lean();
    filter.student = { $in: users.map((u) => u._id) };
  }
  const [items, total, pending] = await Promise.all([
    RewardRedemption.find(filter).sort({ createdAt: -1 }).skip((page - 1) * ADMIN_PAGE).limit(ADMIN_PAGE).populate("student", "fullName username").populate("reward", "name type icon").lean(),
    RewardRedemption.countDocuments(filter),
    RewardRedemption.countDocuments({ status: "pending" }),
  ]);
  return { items, total, pending, pages: Math.max(1, Math.ceil(total / ADMIN_PAGE)) };
}

// Duyệt / huỷ đơn. Huỷ thì hoàn điểm (chỉ một lần); duyệt quà hiện vật thì báo cho em.
async function updateRedemption(id, { status, note }) {
  const patch = {};
  if (status !== undefined) {
    if (!REDEMPTION_STATUSES.includes(status)) throw badRequest("Trạng thái không hợp lệ");
    patch.status = status;
  }
  if (note !== undefined) patch.note = String(note).slice(0, 300);
  const r = await RewardRedemption.findByIdAndUpdate(id, patch, { returnDocument: "after" }).populate("reward", "name costPoints type");
  if (!r) throw notFound("Không tìm thấy đơn");
  if (status === "cancelled" && !r.refunded) {
    await User.updateOne({ _id: r.student }, { $inc: { points: r.pointsSpent } });
    r.refunded = true;
    await r.save();
  }
  if (status === "done" && r.reward?.type === "other") {
    await Notification.create({ user: r.student, type: "gift", icon: "gift", title: `Quà “${r.reward.name}” đã sẵn sàng`, body: "Thầy cô đã duyệt đơn đổi quà của em.", link: "/doi-qua" });
  }
  return r;
}

module.exports = { listRedemptions, updateRedemption, COSMETIC_TYPES, listRewards, myRedemptions, inventory, redeem, equip, createReward, updateReward, removeReward };
