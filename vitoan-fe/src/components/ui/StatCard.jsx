import { Link } from "react-router-dom";
import { cn } from "../../lib/utils";

// Mỗi thẻ: một con số lớn, nhãn, và một dòng nói rõ con số đó đếm cái gì.
export default function StatCard({ icon: Icon, label, value, sub, color, to, progress }) {
  const body = (
    <>
      <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl sm:h-14 sm:w-14", color)}>
        <Icon className="h-7 w-7 sm:h-8 sm:w-8" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2">
          <span className="font-display text-2xl font-extrabold text-slate-800">{value}</span>
          <span className="font-bold text-slate-600">{label}</span>
        </p>
        <p className="text-sm text-slate-500">{sub}</p>
        {progress !== undefined && (
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-emerald-500 transition-[width]" style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>
    </>
  );
  const cls = "flex items-center gap-3 rounded-2xl bg-white p-4 shadow-elevation-1 sm:p-5";
  return to ? (
    <Link to={to} className={cn(cls, "transition hover:-translate-y-0.5")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
