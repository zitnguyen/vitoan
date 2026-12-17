// Khung màn làm bài dùng chung cho Luyện tập và Ôn câu sai, để hai màn luôn giống nhau.
import { ChevronLeft, ChevronRight, Star, Check, X } from "../../components/ui/icons.jsx";
import Button from "../../components/ui/Button.jsx";
import { cn } from "../../lib/utils";

// Đầu trang: nút về bên trái, tên bài ở giữa, `right` (điểm, đồng hồ) bên phải.
export function QuizHeader({ back, eyebrow, title, right }) {
  return (
    <div className="relative z-30 shrink-0 bg-gradient-to-r from-sky-400 via-blue-500 to-violet-500 px-4 py-2.5 shadow-[0_8px_24px_-12px_rgba(59,130,246,0.7)]">
      <div className="mx-auto grid max-w-[92rem] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)] lg:px-8">
        {back}
        <div className="min-w-0 text-white sm:text-center">
          <p className="truncate text-xs font-bold uppercase tracking-wider text-white/80">{eyebrow}</p>
          <h1 className="truncate font-display text-lg font-black">{title}</h1>
        </div>
        <div className="flex items-center gap-2 justify-self-end">{right}</div>
      </div>
    </div>
  );
}

export const BACK_CLASS = "flex h-10 w-fit items-center gap-1 justify-self-start rounded-full bg-white/15 px-2.5 font-bold text-white hover:bg-white/25 sm:pr-4";

// Lộ trình làm bài: bấm số để xem lại / nhảy tới câu.
export function QuestionNav({ questions, checked, current, isAnswered, onSelect }) {
  const results = Object.values(checked);
  return (
    <div className="mb-3 flex shrink-0 items-center gap-2 rounded-2xl bg-white p-2 shadow-elevation-1">
      <div className="flex flex-1 flex-wrap gap-1.5">
        {questions.map((q, idx) => {
          const r = checked[q._id];
          return (
            <button
              key={q._id}
              type="button"
              onClick={() => onSelect(idx)}
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition",
                r ? (r.correct ? "bg-emerald-500 text-white" : "bg-rose-400 text-white") : isAnswered(q) ? "bg-secondary/20 text-secondary" : "bg-slate-100 text-slate-500 hover:bg-slate-200",
                idx === current && "ring-2 ring-secondary ring-offset-2"
              )}
            >
              {r ? r.correct ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" /> : idx + 1}
            </button>
          );
        })}
      </div>
      <div className="shrink-0 text-right">
        <p className="text-xs font-bold uppercase text-slate-400">Đúng</p>
        <p className="font-display text-lg font-extrabold text-emerald-600">
          <Star className="mb-0.5 inline h-4 w-4 fill-amber-400 text-amber-400" /> {results.filter((r) => r.correct).length}/{results.length}
        </p>
      </div>
    </div>
  );
}

// Thanh dưới: Câu trước · Chấm câu · Câu sau.
export function QuizBottomBar({ current, total, onGo, locked, canCheck, checking, onCheck }) {
  return (
    <div className="z-30 shrink-0 border-t border-slate-200/70 bg-white/90 backdrop-blur">
      <div className="mx-auto grid max-w-[92rem] grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
        <div>
          <Button variant="outline" disabled={current === 0} onClick={() => onGo(current - 1)} className="whitespace-nowrap rounded-full px-3 sm:px-5">
            <ChevronLeft className="h-4 w-4" /> Câu trước
          </Button>
        </div>
        <div className="flex justify-center">
          {!locked && (
            <Button onClick={onCheck} disabled={!canCheck || checking} className="whitespace-nowrap rounded-full px-5 sm:px-8">
              {checking ? "Đang chấm..." : "Chấm câu"}
            </Button>
          )}
        </div>
        <div className="flex justify-end">
          <Button variant="outline" disabled={current >= total - 1} onClick={() => onGo(current + 1)} className="whitespace-nowrap rounded-full px-3 sm:px-5">
            Câu sau <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

// Dòng kết quả dưới thẻ câu hỏi sau khi đã chấm.
export function ResultStrip({ correct, message, onExplain, owl, explainIcon }) {
  return (
    <div className={cn("mt-3 flex shrink-0 flex-wrap items-center gap-3 rounded-2xl px-4 py-2 ring-1", correct ? "bg-emerald-50 ring-emerald-100" : "bg-rose-50 ring-rose-100")}>
      {owl}
      <p className={cn("flex-1 font-display font-bold", correct ? "text-emerald-700" : "text-rose-600")}>{message}</p>
      {!correct && (
        <button type="button" onClick={onExplain} className="flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-sm font-bold text-amber-700 ring-1 ring-amber-200 hover:bg-amber-50">
          {explainIcon} Xem giải thích
        </button>
      )}
    </div>
  );
}
