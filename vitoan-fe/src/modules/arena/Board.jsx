import { Clock } from "../../components/ui/icons.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import { cn } from "../../lib/utils";
import { Img3D } from "../../lib/icons3d.jsx";
import { RANK_COLOR, mmss } from "./arenaUi.jsx";

// ---------- Bảng xếp hạng ----------
export function Board({ data, label }) {
  if (!data) return <Spinner />;
  const { top, me } = data;
  if (top.length === 0) return <p className="py-6 text-center font-semibold text-slate-400">Chưa ai thi đấu {label} — em hãy là người đầu tiên!</p>;
  const meInTop = top.some((r) => r.isMe);
  return (
    <ol className="space-y-2">
      {top.map((r) => (
        <li
          key={r.student}
          className={cn(
            "flex items-center gap-2 rounded-2xl px-2 py-2.5 sm:gap-3 sm:px-3",
            r.isMe ? "bg-primary/10 ring-2 ring-primary/30" : r.rank <= 3 ? "bg-amber-50" : "bg-slate-50"
          )}
        >
          <span className="flex w-7 shrink-0 justify-center sm:w-8 font-display text-xl font-black text-slate-500">{r.rank <= 3 ? <Img3D name="medal" className={cn("h-7 w-7", RANK_COLOR[r.rank - 1])} /> : r.rank}</span>
          <span className="min-w-0 flex-1 break-words text-sm font-bold leading-tight text-slate-800 sm:text-base">
            {r.name}
            {r.isMe && <span className="ml-1 text-primary"> (em)</span>}
          </span>
          <span className="font-display text-base font-black text-emerald-600 sm:text-lg">
            {r.score}/{r.totalQuestions}
          </span>
          <span className="flex shrink-0 items-center justify-end gap-1 text-sm font-semibold text-slate-500 sm:w-20 sm:text-base">
            <Clock className="h-4 w-4" />
            {mmss(r.durationSeconds)}
          </span>
        </li>
      ))}
      {me && !meInTop && (
        <li className="mt-1 flex items-center gap-3 rounded-2xl bg-primary/10 px-3 py-2.5 ring-2 ring-primary/30">
          <span className="w-8 text-center font-display text-xl font-black text-slate-500">{me.rank}</span>
          <span className="flex-1 font-bold text-slate-800">Em</span>
          <span className="font-display text-lg font-black text-emerald-600">
            {me.score}/{me.totalQuestions}
          </span>
          <span className="flex w-20 items-center justify-end gap-1 font-semibold text-slate-500">
            <Clock className="h-4 w-4" />
            {mmss(me.durationSeconds)}
          </span>
        </li>
      )}
    </ol>
  );
}

// ---------- Vòng đếm ngược ----------
export function TimerRing({ remaining, total }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, remaining / total);
  const low = remaining <= 5;
  return (
    <div className={cn("relative h-16 w-16 shrink-0", low && "animate-pulse")}>
      <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90">
        <circle cx="32" cy="32" r={r} stroke="#e2e8f0" strokeWidth="7" fill="none" />
        <circle cx="32" cy="32" r={r} stroke={low ? "#ef4444" : "#2563eb"} strokeWidth="7" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
      </svg>
      <span className={cn("absolute inset-0 flex items-center justify-center font-display text-2xl font-black", low ? "text-red-500" : "text-slate-800")}>{Math.ceil(remaining)}</span>
    </div>
  );
}
