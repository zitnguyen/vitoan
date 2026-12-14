export const LETTERS = ["A", "B", "C", "D", "E", "F"];

export const TEST_TYPE_LABEL = { topic: "Kiểm tra chủ đề", midterm: "Kiểm tra giữa kỳ", final: "Kiểm tra cuối kỳ" };

export const LEVEL_LABEL = { easy: "Dễ", medium: "Trung bình", hard: "Khó" };

export function formatDuration(seconds) {
  const s = Math.max(0, seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return [h, m, sec].map((v) => String(v).padStart(2, "0")).join(":");
}
