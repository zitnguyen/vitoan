import { CheckCircle2, CircleDashed } from "../../components/ui/icons.jsx";

export const SUBJECT_STYLES = {
  toan: {
    label: "Toán",
    icon: "numbers",
    art: "abacus",
    hero: "linear-gradient(120deg,#d4ecff 0%,#dfe3ff 55%,#ece0ff 100%)",
    active: "from-sky-400 to-blue-500",
    text: "text-blue-600",
    soft: "bg-sky-50",
    ring: "ring-sky-300",
  },
  "tieng-viet": {
    label: "Tiếng Việt",
    icon: "letters",
    art: "openBook",
    hero: "linear-gradient(120deg,#ffeccc 0%,#ffe2d6 55%,#ffdcea 100%)",
    active: "from-amber-400 to-orange-500",
    text: "text-orange-600",
    soft: "bg-orange-50",
    ring: "ring-orange-300",
  },
};

// Trạng thái + % đã học của 1 bài (xem video, đọc lý thuyết, luyện tập).
export function LessonStatusPill({ status, learnPercent = 0 }) {
  if (status === "completed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-bold text-green-700">
        <CheckCircle2 className="h-3.5 w-3.5" /> Đã học
      </span>
    );
  }
  if (status === "learning") {
    return (
      <span className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-700">
        <CircleDashed className="h-3.5 w-3.5" /> Đang học · {learnPercent}%
        <span className="h-1.5 w-12 overflow-clip rounded-full bg-amber-200">
          <span className="block h-full rounded-full bg-amber-500" style={{ width: `${learnPercent}%` }} />
        </span>
      </span>
    );
  }
  return <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-500">Chưa học</span>;
}
