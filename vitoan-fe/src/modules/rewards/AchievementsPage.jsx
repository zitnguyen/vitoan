import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Trophy, Award, X } from "../../components/ui/icons.jsx";
import { badgeService } from "../../api/services";
import { useAuth } from "../../context/AuthContext.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import Overlay from "../../components/ui/Overlay.jsx";
import { cn } from "../../lib/utils";
import PageHeader from "../../components/ui/PageHeader.jsx";
import { Img3D } from "../../lib/icons3d.jsx";
import LoadError from "../../components/ui/LoadError.jsx";
import BadgeMedal from "./BadgeMedal.jsx";
import { KIND, KIND_ORDER, fmt, kindOf } from "./badgeMeta.js";
import Tabs from "../../components/ui/Tabs.jsx";

const FILTERS = [
  ["all", "Tất cả"],
  ["earned", "Đã đạt"],
  ["todo", "Chưa đạt"],
];

function BadgeCard({ badge, earnedAt, value, onOpen }) {
  const earned = !!earnedAt;
  const shown = Math.min(value || 0, badge.conditionValue);
  const percent = Math.round((shown / badge.conditionValue) * 100);
  const k = kindOf(badge);

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Xem huy hiệu ${badge.name}`}
      className={cn(
        "group relative flex flex-col items-center overflow-hidden rounded-[1.25rem] p-5 text-center shadow-elevation-1 transition hover:-translate-y-1 hover:shadow-elevation-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary",
        earned ? "bg-gradient-to-b from-amber-50 via-white to-white" : "bg-white"
      )}
    >
      <div className="relative mt-1 transition duration-300 group-hover:scale-105">
        <BadgeMedal badge={badge} earned={earned} />
      </div>
      <p className={cn("relative mt-4 font-display text-lg font-black leading-tight", earned ? "text-[#0b2340]" : "text-slate-500")}>{badge.name}</p>
      {earned ? (
        <p className="relative mt-auto pt-3 text-sm font-extrabold text-amber-600">Đạt ngày {new Date(earnedAt).toLocaleDateString("vi-VN")}</p>
      ) : (
        <div className="relative mt-auto w-full pt-4">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-gradient-to-r from-primary to-sky-400 transition-[width]" style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-1.5 text-sm font-extrabold text-slate-400">
            {fmt(shown)}/{fmt(badge.conditionValue)} {k.unit}
          </p>
        </div>
      )}
    </button>
  );
}

// Bấm vào một huy hiệu: cách nhận, tiến độ (còn thiếu bao nhiêu), nút "làm ngay" và các chặng của nhóm đó.
function BadgeDialog({ badge, badges, earnedBy, stats, learnTo, onPick, onClose }) {
  const k = kindOf(badge);
  const earnedAt = earnedBy.get(String(badge._id));
  const earned = !!earnedAt;
  const value = stats[badge.conditionType] || 0;
  const shown = Math.min(value, badge.conditionValue);
  const percent = Math.round((shown / badge.conditionValue) * 100);
  const left = badge.conditionValue - shown;
  const path = badges.filter((b) => b.conditionType === badge.conditionType).sort((a, b) => a.conditionValue - b.conditionValue);
  const goTo = { learn: learnTo, missions: "/nhiem-vu" }[k.go] || "/";

  return createPortal(
    <Overlay onClose={onClose} label={`Huy hiệu ${badge.name}`} className="fixed inset-0 z-[85] flex items-center justify-center bg-[#0b2340]/55 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="relative max-h-full w-full max-w-md animate-pop-in overflow-y-auto rounded-[1.5rem] bg-white px-6 pb-6 pt-8 text-center shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onClose} aria-label="Đóng" className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100">
          <X className="h-5 w-5" />
        </button>

        <div className="flex justify-center">
          <BadgeMedal badge={badge} earned={earned} size="h-32 w-32" inner="h-20 w-20" />
        </div>
        <p className="mt-4 text-xs font-extrabold uppercase tracking-wider text-slate-400">{k.group}</p>
        <h2 className="font-display text-2xl font-black text-[#0b2340]">{badge.name}</h2>

        <div className="mt-4 rounded-2xl bg-slate-50 px-4 py-3 text-left">
          <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">Cách nhận</p>
          <p className="font-bold text-[#0b2340]">{k.how(badge.conditionValue)}</p>
        </div>

        {earned ? (
          <p className="mt-3 rounded-2xl bg-emerald-50 px-4 py-3 font-extrabold text-emerald-700">Em đã đạt vào ngày {new Date(earnedAt).toLocaleDateString("vi-VN")}</p>
        ) : (
          <div className="mt-3 text-left">
            <div className="h-3 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-gradient-to-r from-primary to-sky-400" style={{ width: `${percent}%` }} />
            </div>
            <div className="mt-1.5 flex justify-between text-sm font-bold">
              <span className="text-slate-500">
                <b className="text-[#0b2340]">{fmt(shown)}</b>/{fmt(badge.conditionValue)} {k.unit}
              </span>
              <span className="font-extrabold text-amber-600">
                Còn {fmt(left)} {k.unit}
              </span>
            </div>
            <Link to={goTo} onClick={onClose} className="mt-4 block rounded-full bg-primary py-3 text-center font-display text-base font-black text-white shadow-[0_4px_0_0_#1d4ed8] transition hover:-translate-y-0.5">
              {k.goText}
            </Link>
          </div>
        )}

        {path.length > 1 && (
          <div className="mt-5 border-t border-slate-100 pt-4 text-left">
            <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">Chặng đường {k.group.toLowerCase()}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {path.map((b) => {
                const got = earnedBy.has(String(b._id));
                return (
                  <button
                    key={b._id}
                    type="button"
                    onClick={() => onPick(b)}
                    className={cn(
                      "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-extrabold transition",
                      b._id === badge._id ? "bg-primary text-white" : got ? "bg-amber-100 text-amber-700 hover:bg-amber-200" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                    )}
                  >
                    <Img3D name={got ? "check" : "lock"} className="h-4 w-4" /> {fmt(b.conditionValue)}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Overlay>,
    document.body
  );
}

export default function AchievementsPage() {
  const { user } = useAuth();
  const [badges, setBadges] = useState([]);
  const [earned, setEarned] = useState([]);
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadFail, setLoadFail] = useState("");
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState(null);

  useEffect(() => {
    // progress() trao huy hiệu vừa đủ điều kiện nên phải xong trước khi đọc danh sách đã đạt
    badgeService
      .progress()
      .then((statsRes) => Promise.all([badgeService.list(), badgeService.myBadges(), statsRes]))
      .then(([badgesRes, earnedRes, statsRes]) => {
        setBadges(badgesRes.data);
        setEarned(earnedRes.data);
        setStats(statsRes.data);
        setLoading(false);
      })
      .catch((err) => setLoadFail(err.apiMessage || "Không thể tải dữ liệu"));
  }, []);

  const earnedBy = useMemo(() => new Map(earned.map((sb) => [String(sb.badge?._id), sb.achievedAt])), [earned]);
  const isEarned = (b) => earnedBy.has(String(b._id));
  const ratio = (b) => Math.min(1, (stats[b.conditionType] || 0) / b.conditionValue);

  const groups = useMemo(() => {
    const visible = badges.filter((b) => (filter === "earned" ? isEarned(b) : filter === "todo" ? !isEarned(b) : true));
    return KIND_ORDER.map((type) => ({
      type,
      title: KIND[type].group,
      items: visible.filter((b) => b.conditionType === type).sort((a, b) => a.conditionValue - b.conditionValue),
      total: badges.filter((b) => b.conditionType === type).length,
      got: badges.filter((b) => b.conditionType === type && isEarned(b)).length,
    })).filter((g) => g.items.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [badges, earnedBy, filter]);

  if (loadFail) return <LoadError message={loadFail} />;
  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Spinner />
      </div>
    );
  }

  const earnedCount = badges.filter(isEarned).length;
  const learnTo = user?.grade?.slug ? `/lop/${user.grade.slug}/toan` : "/chon-lop";
  const next = badges.filter((b) => !isEarned(b)).sort((a, b) => ratio(b) - ratio(a))[0];
  const counts = { all: badges.length, earned: earnedCount, todo: badges.length - earnedCount };

  return (
    <div className="page">
      <PageHeader icon={Trophy} tone="amber" title="Thành tích" />

      {badges.length === 0 ? (
        <div className="mt-5 flex flex-col items-center rounded-2xl bg-white p-10 text-center shadow-elevation-1">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <Award className="h-7 w-7" />
          </span>
          <p className="mt-4 text-body text-slate-500">Chưa có huy hiệu nào được thiết lập.</p>
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <div className="flex items-center gap-4 rounded-[1.25rem] bg-white px-5 py-4 shadow-elevation-1">
              <Img3D name="goldMedal" className="h-12 w-12 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg font-black text-[#0b2340]">
                  Đã sưu tầm {earnedCount}/{badges.length} huy hiệu
                </p>
                <div className="mt-2 h-3 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-orange-400" style={{ width: `${(earnedCount / badges.length) * 100}%` }} />
                </div>
              </div>
            </div>

            {next ? (
              <button type="button" onClick={() => setOpen(next)} className="flex items-center gap-4 rounded-[1.25rem] bg-white px-5 py-4 text-left shadow-elevation-1 transition hover:-translate-y-0.5">
                <BadgeMedal badge={next} earned={false} size="h-16 w-16" inner="h-9 w-9" mark={false} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">Sắp đạt được</p>
                  <p className="truncate font-display text-lg font-black text-[#0b2340]">{next.name}</p>
                  <p className="text-sm font-bold text-amber-600">
                    Còn {fmt(next.conditionValue - Math.min(stats[next.conditionType] || 0, next.conditionValue))} {kindOf(next).unit}
                  </p>
                </div>
              </button>
            ) : (
              <div className="flex items-center gap-4 rounded-[1.25rem] bg-amber-50 px-5 py-4 shadow-elevation-1">
                <Img3D name="trophy" className="h-12 w-12 shrink-0" />
                <p className="font-display text-lg font-black text-amber-800">Em đã sưu tầm đủ mọi huy hiệu!</p>
              </div>
            )}
          </div>

          <Tabs className="mt-6" value={filter} onChange={setFilter} items={FILTERS.map(([key, label]) => ({ key, label, count: counts[key] }))} />

          {groups.length === 0 ? (
            <p className="mt-6 rounded-2xl bg-white p-8 text-center font-bold text-slate-400 shadow-elevation-1">Không có huy hiệu nào khớp bộ lọc này.</p>
          ) : (
            groups.map((g) => (
              <section key={g.type} className="mt-7">
                <h2 className="flex items-baseline gap-2 font-display text-xl font-black text-[#0b2340]">
                  {g.title}
                  <span className="text-base font-bold text-slate-400">
                    {g.got}/{g.total}
                  </span>
                </h2>
                <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
                  {g.items.map((badge) => (
                    <BadgeCard key={badge._id} badge={badge} earnedAt={earnedBy.get(String(badge._id))} value={stats[badge.conditionType] || 0} onOpen={() => setOpen(badge)} />
                  ))}
                </div>
              </section>
            ))
          )}
        </>
      )}

      {open && <BadgeDialog badge={open} badges={badges} earnedBy={earnedBy} stats={stats} learnTo={learnTo} onPick={setOpen} onClose={() => setOpen(null)} />}
    </div>
  );
}
