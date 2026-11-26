import { cn } from "../../lib/utils";

// Tiêu đề trang dùng chung cho mọi trang học sinh — phong cách hiện đại giống trang chủ:
// dải gradient pastel theo khu vực (tone), tiêu đề đậm, hình 3D cỡ lớn bay nhẹ ở góc phải.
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

export default function PageHeader({ icon: Icon, title, subtitle, tone = "green", right, className }) {
  return (
    <div
      className={cn("relative flex flex-wrap items-center gap-x-5 gap-y-4 overflow-clip rounded-[1.75rem] px-5 py-5 sm:px-7", className)}
      style={{ background: TONES[tone] || TONES.green }}
    >
      {Icon && (
        <span className="hidden h-16 w-16 shrink-0 items-center justify-center sm:flex">
          <Icon className="h-16 w-16" />
        </span>
      )}
      <div className="relative min-w-[14rem] flex-1">
        <h1 className="font-display text-2xl font-black leading-tight text-[#0b2340] sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl font-semibold text-slate-600">{subtitle}</p>}
      </div>
      {right && <div className="relative flex w-full flex-wrap gap-3 sm:w-auto">{right}</div>}
    </div>
  );
}
