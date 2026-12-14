const ArenaConfig = require("../../models/ArenaConfig");

const DEFAULTS = {
  challengeHours: 24,
  playMinutes: 15,
  maxPending: 3,
  declineCooldownHours: 12,
  dailyPaidRuns: 5,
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
  return { value: out };
}

module.exports = { getArenaConfig, clearArenaConfigCache, sanitizeArenaConfig, ARENA_DEFAULTS: DEFAULTS };
