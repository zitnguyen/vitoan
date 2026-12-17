import { cn } from "../../lib/utils";
import { TierIcon } from "./arenaUi.jsx";

// Dải hạng gọn một khối: hạng + thanh lên hạng bên trái, bốn số liệu bên phải.
// Giải thích chi tiết để trong tooltip (title), không viết thành chữ dài trên màn hình.
export default function RankPanel({ ov, tier, onOpenHistory }) {
  if (!ov || !tier) return <div aria-hidden className="h-[9.5rem] animate-pulse rounded-[1.25rem] bg-white/70 shadow-elevation-1 lg:h-28" />;
  const { stats, config, rating } = ov;

  const items = [
    { v: stats.runs, l: "Trận đã chơi", open: "all", tip: "Gồm đấu luyện, đấu trực tuyến và thách đấu" },
    { v: `${stats.best}/${config.questions}`, l: "Điểm cao nhất", open: "all", tip: "Số câu đúng nhiều nhất trong một trận" },
    {
      v: (
        <>
          <span className="text-emerald-600">{stats.wins}</span>
          <span className="mx-1 text-slate-300">·</span>
          <span className="text-rose-500">{stats.losses}</span>
        </>
      ),
      l: "Thắng · Thua",
      open: "all",
      tip: `Tính cả đấu trực tuyến và thách đấu${stats.draws ? `, hòa ${stats.draws} trận` : ""}`,
    },
    { v: `${stats.paidLeft}/${config.dailyPaidRuns}`, l: "Lượt thưởng hôm nay", tip: "Mỗi trận trong số lượt này được cộng điểm thưởng" },
  ];

  return (
    <section aria-label="Hạng đấu trường" className="flex flex-col gap-4 rounded-[1.25rem] bg-white p-4 shadow-elevation-1 ring-1 ring-slate-100 sm:p-5 lg:flex-row lg:items-center lg:gap-8">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-violet-50">
          <TierIcon tier={tier} className="h-11 w-11" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl font-black leading-tight text-slate-800">
            Hạng {tier.name} <span className="text-base font-bold text-slate-400">· {rating.toLocaleString("vi-VN")} điểm</span>
          </h1>
          <div className="mt-2 h-2.5 overflow-clip rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-orange-400 transition-[width] duration-700" style={{ width: `${tier.progress}%` }} />
          </div>
          <p className="mt-1.5 text-sm font-bold text-slate-500">{tier.next ? `Còn ${tier.next.need} điểm lên hạng ${tier.next.name}` : "Hạng cao nhất"}</p>
        </div>
      </div>

      <dl className="grid grid-cols-4 divide-x divide-slate-100 border-t border-slate-100 pt-3 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
        {items.map((s) => {
          const body = (
            <>
              <dd className="font-display text-xl font-black leading-tight text-slate-800 sm:text-2xl">{s.v}</dd>
              <dt className={cn("mt-0.5 text-[11px] font-bold leading-tight sm:text-xs", s.open ? "text-primary" : "text-slate-500")}>{s.l}</dt>
            </>
          );
          return s.open ? (
            <button key={s.l} type="button" title={`${s.tip}. Bấm để xem lịch sử`} onClick={() => onOpenHistory(s.open)} className="rounded-xl px-2 py-1 text-center transition hover:bg-primary/5 first:pl-0 lg:px-5">
              {body}
            </button>
          ) : (
            <div key={s.l} title={s.tip} className="px-2 py-1 text-center last:pr-0 lg:px-5">
              {body}
            </div>
          );
        })}
      </dl>
    </section>
  );
}
