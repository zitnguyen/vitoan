import { Link } from "react-router-dom";
import Spinner from "../../components/ui/Spinner.jsx";
import { cn } from "../../lib/utils";
import { Img3D } from "../../lib/icons3d.jsx";
import UserAvatar from "../../components/common/UserAvatar.jsx";
import UserName from "../../components/common/UserName.jsx";
import { CARD, SectionTitle, NAVY } from "./homeUi.jsx";

// ---------- 5. Cột phải ----------
export function DailyMissions({ missions, onClaim, claimingId }) {
  const daily = (missions || []).filter((m) => m.type === "daily").slice(0, 3);
  return (
    <section className={cn(CARD, "p-4")}>
      <SectionTitle icon="target" to="/nhiem-vu">
        Nhiệm vụ hôm nay
      </SectionTitle>
      {!missions ? (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      ) : daily.length === 0 ? (
        <p className="text-sm font-semibold text-slate-400">Chưa có nhiệm vụ.</p>
      ) : (
        <div className="space-y-2">
          {daily.map((m) => {
            const done = m.progress >= m.goalValue;
            const pct = Math.min(100, Math.round((m.progress / m.goalValue) * 100));
            return (
              <div key={m._id} className={cn("rounded-xl p-2.5", done ? "bg-green-50" : "bg-slate-50")}>
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 break-words text-sm font-extrabold" style={{ color: NAVY }}>
                    {m.title}
                  </p>
                  {m.claimed ? (
                    <Img3D name="check" className="h-6 w-6 shrink-0" />
                  ) : (
                    <span className="flex shrink-0 items-center gap-1 rounded-full bg-white px-2 py-0.5 text-xs font-extrabold text-sky-600">
                      <Img3D name="gem" className="h-4 w-4" />+{m.rewardPoints}
                    </span>
                  )}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-clip rounded-full bg-white">
                    <div className={cn("h-full rounded-full", done ? "bg-green-500" : "bg-gradient-to-r from-amber-400 to-orange-400")} style={{ width: `${pct}%` }} />
                  </div>
                  <span className="text-xs font-bold text-slate-400">
                    {Math.min(m.progress, m.goalValue)}/{m.goalValue}
                  </span>
                </div>
                {done && !m.claimed && (
                  <button type="button" onClick={() => onClaim(m)} disabled={claimingId === m._id} className="mt-2 block w-full rounded-xl bg-amber-400 py-1.5 text-center text-sm font-extrabold text-white hover:bg-amber-500 disabled:opacity-60">
                    {claimingId === m._id ? "Đang nhận..." : "Nhận thưởng!"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

export function WeekActivity({ stats }) {
  const days = (stats?.byDate || []).slice(-7);
  const max = Math.max(1, ...days.map((d) => d.attempts));
  return (
    <section className={cn(CARD, "p-4")}>
      <SectionTitle icon="calendar" to="/thong-ke" linkText="Thống kê">
        Tuần này của em
      </SectionTitle>
      {!days.some((d) => d.attempts) && (
        <p className="-mt-1 mb-2 text-sm font-semibold text-slate-500">Tuần này em chưa luyện tập bài nào.</p>
      )}
      <div className="flex h-32 items-end justify-between gap-2">
        {days.map((d, i) => {
          const isToday = i === days.length - 1;
          return (
            <div key={d.date} className="flex flex-1 flex-col items-center gap-1.5">
              <span className="text-xs font-extrabold text-slate-400">{d.attempts || ""}</span>
              <div className="flex h-20 w-full items-end">
                <div
                  className={cn("w-full rounded-t-xl transition-[height]", d.attempts ? (isToday ? "bg-gradient-to-t from-primary to-sky-400" : "bg-gradient-to-t from-sky-400 to-sky-300") : "bg-slate-100")}
                  style={{ height: `${d.attempts ? Math.max(14, (d.attempts / max) * 100) : 10}%` }}
                />
              </div>
              <span className={cn("text-xs font-extrabold", isToday ? "text-primary" : "text-slate-400")}>{WEEKDAYS[new Date(d.date).getDay()]}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export const PODIUM_BG = ["bg-amber-100", "bg-slate-100", "bg-orange-100"];

export function ClassRank({ rows }) {
  const top = (rows || []).slice(0, 3);
  const me = (rows || []).find((r) => r.isMe);
  return (
    <section className={cn(CARD, "p-4")}>
      <SectionTitle icon="trophy" to="/xep-hang">
        Bảng xếp hạng lớp
      </SectionTitle>
      {!rows ? (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      ) : (
        <div className="space-y-2">
          {top.map((r, i) => (
            <div key={r._id} className={cn("flex items-center gap-3 rounded-2xl px-3 py-2", PODIUM_BG[i], r.isMe && "ring-2 ring-primary")}>
              <span className="w-5 text-center font-display text-lg font-black text-slate-500">{r.rank}</span>
              <UserAvatar user={r} size="h-9 w-9" />
              <span className="min-w-0 flex-1">
                <UserName user={r} name={`${r.fullName}${r.isMe ? " (em)" : ""}`} className="text-sm" showTitle={false} />
              </span>
              <span className="text-sm font-extrabold text-primary">{r.score}</span>
            </div>
          ))}
          {me && me.rank > 3 && (
            <div className="flex items-center gap-3 rounded-2xl bg-green-50 px-3 py-2 ring-2 ring-primary">
              <span className="w-5 text-center font-display text-lg font-black text-primary">{me.rank}</span>
              <UserAvatar user={me} size="h-9 w-9" />
              <span className="min-w-0 flex-1 break-words text-sm font-extrabold" style={{ color: NAVY }}>
                Em
              </span>
              <span className="text-sm font-extrabold text-primary">{me.score}</span>
            </div>
          )}
          {top.length === 0 && <p className="text-sm font-semibold text-slate-400">Học bài đầu tiên để lên bảng nhé!</p>}
        </div>
      )}
    </section>
  );
}

export function BadgeCard({ earned, total }) {
  const pct = total ? Math.round((earned / total) * 100) : 0;
  return (
    <Link to="/thanh-tich" className={cn(CARD, "group flex items-center gap-4 p-5 transition hover:-translate-y-0.5")}>
      <Img3D name="medal" className="h-16 w-16 shrink-0 transition group-hover:rotate-6 group-hover:scale-110" />
      <div className="min-w-0 flex-1">
        <p className="font-display text-lg font-black" style={{ color: NAVY }}>
          Huy hiệu của em
        </p>
        <p className="text-sm font-bold text-slate-500">
          Đã có <span className="text-amber-500">{earned}</span>/{total} huy hiệu
        </p>
        <div className="mt-2 h-2.5 overflow-clip rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-amber-500" style={{ width: `${pct}%` }} />
        </div>
      </div>
    </Link>
  );
}
