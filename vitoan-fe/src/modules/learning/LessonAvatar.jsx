import { cn } from "../../lib/utils";

// Ô số thứ tự bài học (màu luân phiên theo vị trí bài).
const TONES = [
  "bg-emerald-50 text-emerald-700 ring-emerald-100",
  "bg-sky-50 text-sky-700 ring-sky-100",
  "bg-amber-50 text-amber-700 ring-amber-100",
  "bg-violet-50 text-violet-700 ring-violet-100",
  "bg-rose-50 text-rose-700 ring-rose-100",
];

export default function LessonAvatar({ idx = 0, number, className }) {
  return (
    <span
      className={cn(
        "flex items-center justify-center rounded-2xl font-display text-xl font-black ring-1",
        TONES[idx % TONES.length],
        className
      )}
    >
      {number}
    </span>
  );
}
