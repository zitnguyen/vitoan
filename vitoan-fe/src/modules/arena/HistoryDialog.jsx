import { Link } from "react-router-dom";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { X, Clock, Swords } from "../../components/ui/icons.jsx";
import { arenaService } from "../../api/services";
import Spinner from "../../components/ui/Spinner.jsx";
import { Img3D } from "../../lib/icons3d.jsx";
import { cn } from "../../lib/utils";
import { mmss } from "./arenaUi.jsx";
import Tabs from "../../components/ui/Tabs.jsx";

// Ba chế độ giống hệt ba thẻ ngoài sảnh (cùng tên, cùng màu)
const MODES = {
  solo: { label: "Đấu luyện nhanh", tint: "bg-emerald-100", icon: (c) => <Img3D name="clock" className={c} /> },
  live: { label: "Đấu trực tuyến", tint: "bg-rose-100", icon: (c) => <Img3D name="users" className={c} /> },
  duel: { label: "Đấu thách đấu", tint: "bg-violet-100", icon: (c) => <Swords className={cn(c, "text-violet-600")} /> },
};
const TABS = [{ key: "all", label: "Tất cả" }, { key: "solo", label: "Luyện nhanh" }, { key: "live", label: "Trực tuyến" }, { key: "duel", label: "Thách đấu" }];
const RESULT = {
  win: { label: "Thắng", badge: "bg-emerald-100 text-emerald-700", bar: "bg-emerald-400" },
  lose: { label: "Thua", badge: "bg-rose-100 text-rose-600", bar: "bg-rose-400" },
  draw: { label: "Hòa", badge: "bg-sky-100 text-sky-700", bar: "bg-sky-400" },
};

const STATE = { open: "Chờ nhận lời", accepted: "Chưa xong", declined: "Bị từ chối", expired: "Hết hạn", cancelled: "Đã huỷ" };

const p2 = (n) => String(n).padStart(2, "0");
const dayKey = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}`;
};
function dayLabel(key) {
  const today = dayKey(new Date());
  const yest = dayKey(new Date(Date.now() - 86400000));
  if (key === today) return "Hôm nay";
  if (key === yest) return "Hôm qua";
  const [, m, d] = key.split("-");
  return `${d}/${m}`;
}
const hhmm = (d) => `${p2(new Date(d).getHours())}:${p2(new Date(d).getMinutes())}`;

function Stat({ v, l, tone = "text-slate-800" }) {
  return (
    <div className="flex-1 rounded-2xl bg-slate-50 px-3 py-2 text-center">
      <p className={cn("font-display text-xl font-black leading-tight", tone)}>{v}</p>
      <p className="text-xs font-bold text-slate-500">{l}</p>
    </div>
  );
}

// Cửa sổ "Lịch sử trận đấu": tổng của 3 chế độ chơi, mỗi chế độ một tab.
export default function HistoryDialog({ initialFilter = "all", onClose }) {
  const [filter, setFilter] = useState(initialFilter);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ counts: null, summary: null, total: 0, more: false, page: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback((f, p) => {
    setLoading(true);
    setError("");
    arenaService
      .history({ filter: f, page: p })
      .then((r) => {
        const d = r.data;
        setRows((prev) => (p === 1 ? d.items : [...prev, ...d.items]));
        setMeta({ counts: d.counts, summary: d.summary, total: d.total, more: d.hasMore, page: p });
      })
      .catch((e) => setError(e.apiMessage || "Không tải được lịch sử"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load(filter, 1);
  }, [filter, load]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const groups = useMemo(() => {
    const out = [];
    rows.forEach((r) => {
      const k = dayKey(r.at);
      const last = out[out.length - 1];
      if (last && last.key === k) last.items.push(r);
      else out.push({ key: k, items: [r] });
    });
    return out;
  }, [rows]);

  const s = meta.summary;
  const outOf = rows[0]?.total || 10;
  const pvp = filter === "live" || filter === "duel";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Lịch sử trận đấu" className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-clip rounded-t-[1.75rem] bg-white shadow-elevation-3 sm:rounded-[1.75rem]">
        <header className="flex items-center justify-between gap-3 px-5 pb-2 pt-4">
          <h2 className="font-display text-2xl font-black text-slate-800">Lịch sử trận đấu</h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </header>

        {/* Tab theo 3 chế độ, có số trận */}
        <Tabs
          scroll
          size="sm"
          className="shrink-0 px-5 py-1.5"
          value={filter}
          onChange={setFilter}
          items={TABS.map((t) => ({ key: t.key, label: t.label, count: meta.counts ? meta.counts[t.key] : null }))}
        />

        {/* Tóm tắt theo tab */}
        {s && meta.total > 0 && (
          <div className="flex shrink-0 gap-2 px-5 pb-3 pt-1">
            {filter === "solo" && (
              <>
                <Stat v={`${s.best}/${outOf}`} l="Cao nhất" tone="text-emerald-600" />
                <Stat v={`${s.avg}/${outOf}`} l="Trung bình" />
              </>
            )}
            {pvp && (
              <>
                <Stat v={s.wins} l="Thắng" tone="text-emerald-600" />
                <Stat v={s.draws} l="Hòa" tone="text-sky-600" />
                <Stat v={s.losses} l="Thua" tone="text-rose-500" />
              </>
            )}
            {filter === "all" && (
              <>
                <Stat v={meta.total} l="Tổng trận" />
                <Stat v={`${s.best}/${outOf}`} l="Cao nhất" tone="text-emerald-600" />
                <Stat v={s.wins} l="Thắng" tone="text-emerald-600" />
                <Stat v={s.losses} l="Thua" tone="text-rose-500" />
              </>
            )}
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto border-t border-slate-100 px-5 pb-5 pt-1">
          {error ? (
            <p className="py-10 text-center font-semibold text-rose-500">{error}</p>
          ) : loading && rows.length === 0 ? (
            <Spinner />
          ) : rows.length === 0 ? (
            <p className="py-10 text-center font-semibold text-slate-400">Em chưa chơi trận nào ở chế độ này.</p>
          ) : (
            groups.map((g) => (
              <section key={g.key}>
                <h3 className="sticky top-0 z-10 bg-white py-2 text-sm font-extrabold uppercase tracking-wide text-slate-400">{dayLabel(g.key)}</h3>
                <ul className="space-y-2">
                  {g.items.map((r) => {
                    const m = MODES[r.kind];
                    const res = r.result && RESULT[r.result];
                    const wait = !res && r.state && STATE[r.state];
                    return (
                      <li key={r._id}>
                      <Link to={`/dau-truong/van/${r.slug || r._id}`} onClick={onClose} className="relative flex items-center gap-3 overflow-clip rounded-2xl bg-slate-50 py-2.5 pl-4 pr-3 transition hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500">
                        <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1.5", res ? res.bar : "bg-slate-200")} />
                        <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", m.tint)}>{m.icon("h-6 w-6")}</span>
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-bold leading-tight text-slate-800">
                            {m.label}
                            {res && <span className={cn("rounded-full px-2 py-0.5 text-xs font-extrabold", res.badge)}>{res.label}</span>}
                            {wait && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-extrabold text-slate-600">{wait}</span>}
                            {r.forfeit && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-extrabold text-amber-700">Bỏ dở</span>}
                          </p>
                          <p className="mt-0.5 text-xs font-semibold leading-snug text-slate-500">
                            {r.vs ? `với ${r.vs} · ` : ""}
                            {r.subject} · {hhmm(r.at)}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="font-display text-xl font-black leading-tight text-slate-800">
                            {r.score}
                            <span className="text-sm text-slate-400">/{r.total}</span>
                          </p>
                          <p className="flex items-center justify-end gap-1 text-xs font-semibold text-slate-500">
                            <Clock className="h-3.5 w-3.5" /> {mmss(r.seconds || 0)}
                          </p>
                        </div>
                        <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-slate-300" />
                      </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
          {meta.more && (
            <button type="button" disabled={loading} onClick={() => load(filter, meta.page + 1)} className="mt-4 w-full rounded-full bg-slate-100 py-2.5 font-extrabold text-slate-600 hover:bg-slate-200 disabled:opacity-60">
              {loading ? "Đang tải..." : "Xem thêm"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
