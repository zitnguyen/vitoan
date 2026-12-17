// Thông tin dùng chung cho huy hiệu: hình, màu viền, đơn vị và câu chữ cho từng loại điều kiện.
// Phải khớp enum của models/Badge.js và cách tính ở services/badgeService.js.

export const KIND = {
  lessons_completed: { icon: "books", ring: "from-sky-200 via-blue-400 to-blue-600", group: "Học bài", unit: "bài học", how: (v) => `Học xong ${fmt(v)} bài học`, go: "learn", goText: "Vào học bài" },
  perfect_score: { icon: "hundred", ring: "from-yellow-200 via-amber-400 to-orange-500", group: "Điểm tuyệt đối", unit: "lần", how: (v) => `Đạt điểm tuyệt đối ${fmt(v)} lần`, go: "learn", goText: "Luyện tập ngay" },
  streak: { icon: "fire", ring: "from-orange-200 via-orange-400 to-red-500", group: "Học liên tiếp", unit: "ngày", how: (v) => `Học hoặc điểm danh liên tục ${fmt(v)} ngày`, go: "missions", goText: "Điểm danh hôm nay" },
  points_reached: { icon: "medal", ring: "from-emerald-200 via-emerald-400 to-teal-600", group: "Điểm tích luỹ", unit: "điểm", how: (v) => `Tích luỹ đủ ${fmt(v)} điểm`, go: "missions", goText: "Làm nhiệm vụ" },
};

// Thứ tự các nhóm trên trang Thành tích.
export const KIND_ORDER = ["lessons_completed", "perfect_score", "streak", "points_reached"];

export function fmt(n) {
  return Number(n).toLocaleString("vi-VN");
}

export const kindOf = (badge) => KIND[badge.conditionType] || KIND.lessons_completed;
