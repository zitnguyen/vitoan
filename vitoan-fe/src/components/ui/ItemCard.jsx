import { Link } from "react-router-dom";
import { cn } from "../../lib/utils";

const TILE = {
  violet: "from-violet-50 to-sky-100",
  green: "from-green-50 to-lime-100",
  amber: "from-amber-50 to-orange-100",
  slate: "from-slate-50 to-slate-100",
};

// Thẻ một mục trong danh sách (đề kiểm tra, bài...): ô biểu tượng, tên, nhãn, và dòng kết quả kèm nút ở dưới.
export default function ItemCard({ to, disabled, tone = "violet", icon, title, badge, meta, footer, action, className }) {
  return (
    <Link
      to={disabled ? "#" : to}
      onClick={(e) => disabled && e.preventDefault()}
      aria-disabled={disabled}
      className={cn(
        "group flex flex-col gap-3 rounded-3xl bg-white p-4 shadow-elevation-1 ring-1 ring-slate-200 transition",
        disabled ? "cursor-not-allowed" : "hover:-translate-y-0.5 hover:shadow-elevation-2 hover:ring-primary/30",
        className
      )}
    >
      <div className={cn("flex items-start gap-3", disabled && "opacity-60")}>
        <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br", TILE[tone])}>{icon}</span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg font-extrabold leading-snug text-slate-800">
            {title}
            {badge && <span className="ml-2 align-middle">{badge}</span>}
          </p>
          {meta && <div className="mt-1.5 flex flex-wrap items-center gap-1.5">{meta}</div>}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
        <div className={cn("min-w-0 text-sm font-semibold text-slate-500", disabled && "opacity-80")}>{footer}</div>
        {action}
      </div>
    </Link>
  );
}
