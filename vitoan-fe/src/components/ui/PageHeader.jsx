import { cn } from "../../lib/utils";

const TONES = {
  green: "linear-gradient(120deg,#d7f5e3 0%,#e6f7d4 55%,#fff6d6 100%)",
  blue: "linear-gradient(120deg,#d4ecff 0%,#e1e3ff 60%,#efe3ff 100%)",
  orange: "linear-gradient(120deg,#ffe6c7 0%,#ffe0d6 55%,#ffe0ee 100%)",
  amber: "linear-gradient(120deg,#fff0bf 0%,#ffe3c4 55%,#ffe0e0 100%)",
  violet: "linear-gradient(120deg,#e7dcff 0%,#f1dcff 55%,#ffdcee 100%)",
  pink: "linear-gradient(120deg,#ffdbea 0%,#f1dcff 55%,#dfe7ff 100%)",
};

export function HeaderStat({ value, label, icon: Icon }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white/85 px-4 py-2.5 shadow-sm backdrop-blur">
      {Icon && <Icon className="h-9 w-9 shrink-0" />}
      <div className="leading-tight">
        <p className="font-display text-2xl font-black text-[#0b2340]">{value}</p>
        <p className="text-sm font-bold text-slate-500">{label}</p>
      </div>
    </div>
  );
}

// Tiêu đề trang gọn: một hàng, không khung màu lớn để nhường chỗ cho nội dung chính
export default function PageHeader({ icon: Icon, title, subtitle, right, className }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-3 pb-1", className)}>
      {Icon && (
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white shadow-elevation-1 ring-1 ring-slate-200">
          <Icon className="h-8 w-8" />
        </span>
      )}
      <div className="min-w-[12rem] flex-1">
        <h1 className="font-display text-2xl font-black leading-tight text-[#0b2340] sm:text-[1.7rem]">{title}</h1>
        {subtitle && <p className="text-sm font-semibold text-slate-500 sm:text-base">{subtitle}</p>}
      </div>
      {right && <div className="flex w-full flex-wrap gap-3 sm:w-auto">{right}</div>}
    </div>
  );
}
