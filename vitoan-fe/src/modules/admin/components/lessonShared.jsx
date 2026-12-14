import { cn } from "../../../lib/utils";

export const EMPTY_CHAPTER = { title: "", semester: 1 };

export const EMPTY_LESSON = { title: "", description: "", isPublished: true, isTrial: false, randomQuestionCount: 0 };

export function Tabs({ items, value, onChange, getLabel }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <button
          key={item._id}
          type="button"
          onClick={() => onChange(item._id)}
          className={cn(
            "rounded-full px-4 py-1.5 font-bold transition",
            value === item._id ? "bg-primary text-white shadow-elevation-1" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
          )}
        >
          {getLabel(item)}
        </button>
      ))}
    </div>
  );
}

export const CHAPTER_LABEL = { word: "Chủ đề", re: /^\s*Chủ đề\s*\d+\s*[:.\-–]\s*/i };

export const LESSON_LABEL = { word: "Bài", re: /^\s*Bài\s*\d+\s*[:.\-–]\s*/i };

export const prefixOf = (label, n) => `${label.word} ${n}: `;

export function isLessonMissing(l) {
  return !l.hasVideo || !l.hasContent || l.questionCount === 0;
}
