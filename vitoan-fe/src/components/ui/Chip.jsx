import { cn } from "../../lib/utils";

const TONE = {
  slate: "bg-slate-100 text-slate-600",
  green: "bg-green-100 text-green-700",
  amber: "bg-amber-100 text-amber-700",
  blue: "bg-primary/10 text-primary",
  rose: "bg-rose-100 text-rose-600",
  violet: "bg-violet-100 text-violet-700",
};

// Nhãn nhỏ (mức độ, số câu, trạng thái...) dùng chung cho mọi trang.
export default function Chip({ tone = "slate", icon: Icon, children, className }) {
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-bold", TONE[tone], className)}>
      {Icon && <Icon className="h-3.5 w-3.5" />}
      {children}
    </span>
  );
}
