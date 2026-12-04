// Mốc thời gian của đấu trường, tính theo giờ Việt Nam (UTC+7). Hàm thuần, không đọc DB.
const { vnDayKey, prevDayKey, dayStartMs, todayStart } = require("../../utils/vnDate");

const DAY_MS = 86400000;

// "YYYY-MM-DD" của thứ Hai đầu tuần chứa ngày `date`.
function weekStartKey(date = new Date()) {
  const key = vnDayKey(date);
  const dow = new Date(`${key}T00:00:00Z`).getUTCDay(); // 0 = Chủ nhật
  let k = key;
  for (let i = 0; i < (dow + 6) % 7; i++) k = prevDayKey(k);
  return k;
}

// Khoảng [thứ Hai 0 giờ, thứ Hai tuần sau 0 giờ) của tuần `key`.
function weekRange(key) {
  return { start: new Date(dayStartMs(key)), end: new Date(dayStartMs(key) + 7 * DAY_MS) };
}

function prevWeekKey(key) {
  let k = key;
  for (let i = 0; i < 7; i++) k = prevDayKey(k);
  return k;
}

function nextDayKey(key) {
  return new Date(new Date(`${key}T00:00:00Z`).getTime() + DAY_MS).toISOString().slice(0, 10);
}

const ddmm = (key) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;

// "30/11 – 06/12"
function weekLabel(key) {
  let end = key;
  for (let i = 0; i < 6; i++) end = nextDayKey(end);
  return `${ddmm(key)} – ${ddmm(end)}`;
}

module.exports = { weekStartKey, dayStartMs, weekRange, prevWeekKey, weekLabel, todayStart };
