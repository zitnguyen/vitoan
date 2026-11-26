const ArenaConfig = require("../../models/ArenaConfig");

const DEFAULTS = {
  challengeHours: 24,
  playMinutes: 15,
  maxPending: 3,
  declineCooldownHours: 12,
  dailyPaidRuns: 5,
  weeklyEnabled: true,
  weeklyRewards: [200, 120, 60],
  weeklyMinRuns: 1,
  mixEasy: 4,
  mixMedium: 4,
  mixHard: 2,
  includeListening: false,
};

let cache = null;
let cachedAt = 0;

// Đọc cấu hình (giữ trong bộ nhớ 30 giây để không truy vấn mỗi request).
async function getArenaConfig() {
  if (cache && Date.now() - cachedAt < 30000) return cache;
  const doc = await ArenaConfig.findOne({ key: "main" }).lean();
  cache = { ...DEFAULTS, ...(doc || {}) };
  cachedAt = Date.now();
  return cache;
}

function clearArenaConfigCache() {
  cache = null;
}

// Kiểm tra + làm sạch dữ liệu admin gửi lên. Trả về { value } hoặc { error }.
function sanitizeArenaConfig(body = {}) {
  const out = {};
  const int = (k, min, max, label) => {
    if (body[k] === undefined) return null;
    const n = Number(body[k]);
    if (!Number.isInteger(n) || n < min || n > max) return `${label} phải là số nguyên từ ${min} đến ${max}`;
    out[k] = n;
    return null;
  };
  const errors = [
    int("challengeHours", 1, 72, "Thời hạn nhận lời"),
    int("playMinutes", 5, 60, "Thời gian chơi sau khi nhận lời"),
    int("maxPending", 1, 10, "Số lời mời đang chờ tối đa"),
    int("declineCooldownHours", 0, 72, "Thời gian chờ sau khi bị từ chối"),
    int("dailyPaidRuns", 0, 50, "Số lượt tính điểm thưởng mỗi ngày"),
    int("weeklyMinRuns", 1, 20, "Số lượt tối thiểu để xét giải"),
    int("mixEasy", 0, 10, "Số câu dễ"),
    int("mixMedium", 0, 10, "Số câu trung bình"),
    int("mixHard", 0, 10, "Số câu khó"),
  ].filter(Boolean);
  if (errors.length) return { error: errors[0] };
  if (["mixEasy", "mixMedium", "mixHard"].some((k) => out[k] !== undefined)) {
    const sum = (out.mixEasy ?? 0) + (out.mixMedium ?? 0) + (out.mixHard ?? 0);
    if (sum !== 10) return { error: "Số câu dễ + trung bình + khó phải bằng 10 (một đề có 10 câu)" };
  }
  if (body.includeListening !== undefined) out.includeListening = !!body.includeListening;
  if (body.weeklyEnabled !== undefined) out.weeklyEnabled = !!body.weeklyEnabled;
  if (body.weeklyRewards !== undefined) {
    const r = Array.isArray(body.weeklyRewards) ? body.weeklyRewards.map(Number) : [];
    if (r.length !== 3 || r.some((x) => !Number.isInteger(x) || x < 0 || x > 5000)) return { error: "Phần thưởng giải tuần cần đủ 3 mức, mỗi mức từ 0 đến 5000 điểm" };
    if (!(r[0] >= r[1] && r[1] >= r[2])) return { error: "Phần thưởng hạng trên phải lớn hơn hoặc bằng hạng dưới" };
    out.weeklyRewards = r;
  }
  return { value: out };
}

module.exports = { getArenaConfig, clearArenaConfigCache, sanitizeArenaConfig, ARENA_DEFAULTS: DEFAULTS };
