import { cn } from "../../lib/utils";

const SIZE = {
  md: "min-h-[2.5rem] px-5 text-base",
  sm: "min-h-[2.25rem] px-4 text-sm",
};

// Hàng nút chọn dạng viên thuốc, dùng cho mọi chỗ cần chuyển môn, học kỳ, bộ lọc.
// items: [{ key, label, icon?, count? }]
export default function Tabs({ items, value, onChange, size = "md", scroll = false, className }) {
  return (
    <div
      role="tablist"
      className={cn("flex gap-2", scroll ? "overflow-x-auto [scrollbar-width:none]" : "flex-wrap", className)}
    >
      {items.map((t) => {
        const active = value === t.key;
        const Icon = t.icon;
        return (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.key)}
            className={cn("pill shrink-0 active:scale-[0.96]", SIZE[size], active && "pill-active")}
          >
            {Icon && <Icon className="h-4 w-4" />}
            {t.label}
            {t.count !== undefined && t.count !== null && (
              <span className={cn("rounded-full px-1.5 text-xs font-extrabold", active ? "bg-white/25" : "bg-slate-100 text-slate-500")}>{t.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
