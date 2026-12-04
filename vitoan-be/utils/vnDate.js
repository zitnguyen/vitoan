// Ngày theo giờ Việt Nam (UTC+7). Hàm thuần, không đọc DB – dùng chung cho điểm danh, chuỗi ngày học, đấu trường…
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

// "YYYY-MM-DD" theo giờ Việt Nam: lấy giờ server + 7 tiếng rồi cắt phần ngày.
function vnDayKey(date = new Date()) {
  return new Date(new Date(date).getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);
}

// Ngày liền trước của một "YYYY-MM-DD".
function prevDayKey(key) {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// 0 giờ (giờ VN) của ngày "YYYY-MM-DD", đổi ra mốc thời gian (ms) để truy vấn DB.
const dayStartMs = (key) => new Date(`${key}T00:00:00Z`).getTime() - VN_OFFSET_MS;

// 0 giờ hôm nay theo giờ VN.
const todayStart = () => new Date(dayStartMs(vnDayKey()));

module.exports = { VN_OFFSET_MS, vnDayKey, prevDayKey, dayStartMs, todayStart };
