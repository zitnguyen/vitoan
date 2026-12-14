import { useState } from "react";
import { Link } from "react-router-dom";
import { Play } from "../../components/ui/icons.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { cn } from "../../lib/utils";
import { Img3D } from "../../lib/icons3d.jsx";
import OwlMascot from "../../components/illustrations/OwlMascot.jsx";
import UserAvatar from "../../components/common/UserAvatar.jsx";
import UserName from "../../components/common/UserName.jsx";
import { NAVY } from "./homeUi.jsx";

export const GOAL_CHOICES = [{ n: 3, label: "Nhẹ nhàng" }, { n: 5, label: "Đều đặn" }, { n: 10, label: "Thử thách" }];

// ---------- Vòng tròn mục tiêu hôm nay ----------
export function GoalRing({ value, goal }) {
  const pct = Math.min(1, value / goal);
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-16 w-16 shrink-0">
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
        <circle cx="40" cy="40" r={r} stroke="#e2e8f0" strokeWidth="9" fill="none" />
        <circle cx="40" cy="40" r={r} stroke="url(#goalGrad)" strokeWidth="9" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className="transition-[stroke-dashoffset] duration-700" />
        <defs>
          <linearGradient id="goalGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#22c55e" />
            <stop offset="100%" stopColor="#00b14f" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {pct >= 1 ? <Img3D name="check" className="h-7 w-7" /> : <span className="font-display text-lg font-black" style={{ color: NAVY }}>{value}/{goal}</span>}
      </div>
    </div>
  );
}

// ---------- 1. Lời chào ----------
export function Hero({ user, stats }) {
  const { updatePreferences } = useAuth();
  const [goalOpen, setGoalOpen] = useState(false);
  const DAILY_GOAL = user.dailyGoal || 3; // số lượt luyện tập mỗi ngày (em tự chọn)
  const firstName = user.fullName?.split(" ").pop() || user.username;
  const h = new Date().getHours();
  const hi = h < 11 ? "Chào buổi sáng" : h < 14 ? "Chào buổi trưa" : h < 18 ? "Chào buổi chiều" : "Chào buổi tối";
  const today = stats?.byDate?.[stats.byDate.length - 1]?.attempts || 0;
  const streak = stats?.streak || 0;
  const say =
    today >= DAILY_GOAL
      ? "Em đã hoàn thành mục tiêu hôm nay rồi, giỏi quá!"
      : streak >= 2
      ? `Em đã học ${streak} ngày liên tiếp — giữ lửa nhé!`
      : `Mỗi ngày ${DAILY_GOAL} bài luyện tập nhỏ, em sẽ tiến bộ rất nhanh!`;

  return (
    <section className="relative overflow-clip rounded-[2.25rem] px-5 py-6 sm:px-8" style={{ background: "linear-gradient(120deg,#c9ecff 0%,#e7dcff 55%,#ffe1f0 100%)" }}>
      <div aria-hidden className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/40 blur-2xl" />
      <div className="relative flex flex-col items-center gap-6 lg:flex-row">
        <div className="flex flex-1 flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <OwlMascot className="h-32 w-32 shrink-0 sm:h-36 sm:w-36" />
          <div className="min-w-0">
            <p className="font-bold text-slate-500">{hi},</p>
            <h1 className="font-display text-3xl font-black leading-tight sm:text-4xl" style={{ color: NAVY }}>
              {firstName} ơi!
            </h1>
            <p className="mt-2 max-w-md font-semibold text-slate-600">{say}</p>
            {/* Diện mạo đang dùng (quà đã đổi) */}
            <Link
              to="/doi-qua"
              title="Đổi khung, màu tên, danh hiệu ở trang Đổi quà"
              className="mt-3 inline-flex max-w-full items-center gap-2.5 rounded-full bg-white/85 py-1.5 pl-1.5 pr-5 shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-white active:scale-95"
            >
              <UserAvatar user={user} size="h-9 w-9" decoSize="text-xs" />
              <span className="min-w-0">
                <UserName user={user} className="text-sm" />
              </span>
            </Link>
          </div>
        </div>

        <div className="grid w-full grid-cols-3 items-stretch gap-3 lg:w-auto">
          <div className="flex min-w-[6.5rem] flex-col items-center justify-center rounded-3xl bg-white/80 px-4 py-3 backdrop-blur">
            <Img3D name="fire" className="h-16 w-16" />
            <p className="mt-1 font-display text-2xl font-black text-orange-500">{streak}</p>
            <p className="text-xs font-bold text-slate-500">ngày liên tiếp</p>
          </div>
          <div className="flex min-w-[6.5rem] flex-col items-center justify-center rounded-3xl bg-white/80 px-4 py-3 backdrop-blur">
            <Img3D name="gem" className="h-16 w-16" />
            <p className="mt-1 font-display text-2xl font-black text-sky-500">{(user.points ?? 0).toLocaleString("vi-VN")}</p>
            <p className="text-xs font-bold text-slate-500">điểm thưởng</p>
          </div>
          <div className="relative">
            <button
              type="button"
              onClick={() => setGoalOpen((o) => !o)}
              title="Bấm để xem mục tiêu hôm nay"
              className="flex h-full w-full min-w-[6.5rem] flex-col items-center justify-center rounded-3xl bg-white/80 px-4 py-3 backdrop-blur transition hover:bg-white active:scale-95"
            >
              <GoalRing value={Math.min(today, DAILY_GOAL)} goal={DAILY_GOAL} />
              <p className="mt-1 text-xs font-bold text-slate-500">mục tiêu hôm nay</p>
            </button>
            {goalOpen && (
              <div className="absolute right-0 top-full z-20 mt-2 w-64 rounded-2xl bg-white p-4 text-left shadow-[0_20px_50px_-20px_rgba(11,35,64,0.5)]">
                <p className="flex items-center gap-2 font-display font-black" style={{ color: NAVY }}>
                  <Img3D name="target" className="h-6 w-6" /> Mục tiêu hôm nay
                </p>
                <p className="mt-2 text-sm font-semibold text-slate-600">
                  Hoàn thành <b>{DAILY_GOAL} lượt luyện tập</b> trong ngày. Em đã làm được{" "}
                  <b>
                    {Math.min(today, DAILY_GOAL)}/{DAILY_GOAL}
                  </b>
                  {today >= DAILY_GOAL ? " — xong rồi, giỏi quá!" : `, còn ${DAILY_GOAL - today} lượt nữa.`}
                </p>
                <p className="mt-3 text-xs font-black uppercase tracking-wide text-slate-400">Đổi mục tiêu mỗi ngày</p>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {GOAL_CHOICES.map((g) => (
                    <button
                      key={g.n}
                      type="button"
                      onClick={() => updatePreferences({ dailyGoal: g.n }).catch(() => {})}
                      className={cn("rounded-xl px-1 py-1.5 text-center transition", DAILY_GOAL === g.n ? "bg-primary text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}
                    >
                      <span className="block font-display text-lg font-black leading-none">{g.n}</span>
                      <span className="block text-[11px] font-bold">{g.label}</span>
                    </button>
                  ))}
                </div>
                <Link to="/nhiem-vu" className="mt-3 block rounded-xl bg-primary py-1.5 text-center text-sm font-black text-white">
                  Xem nhiệm vụ &amp; điểm thưởng
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------- 2. Học tiếp ----------
export function ContinueCard({ item, fallbackTo }) {
  const pct = item?.total ? Math.round((item.answered / item.total) * 100) : 0;
  return (
    <Link
      to={item?.to || fallbackTo}
      className="group relative flex items-center gap-4 overflow-clip rounded-[1.75rem] bg-gradient-to-r from-primary to-emerald-500 p-5 text-white shadow-[0_16px_36px_-16px_rgba(0,177,79,0.7)] transition hover:-translate-y-0.5"
    >
      <div aria-hidden className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/15" />
      <Img3D name="rocket" className="relative h-16 w-16 text-white shrink-0 transition group-hover:-translate-y-1 group-hover:rotate-6 sm:h-20 sm:w-20" />
      <div className="relative min-w-0 flex-1">
        <p className="text-sm font-black uppercase tracking-wide text-white/80">{item ? item.sub : "Bắt đầu hành trình"}</p>
        <p className="max-sm:break-words sm:truncate font-display text-xl font-black sm:text-2xl">{item ? item.title : "Chọn chủ đề đầu tiên và học ngay!"}</p>
        {item?.context && <p className="max-sm:break-words sm:truncate text-sm font-bold text-white/90">{item.context}</p>}
        {item?.total > 0 && (
          <div className="mt-2 h-2.5 w-full max-w-sm overflow-clip rounded-full bg-white/30">
            <div className="h-full rounded-full bg-white" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>
      <span className="relative hidden shrink-0 items-center gap-2 rounded-full bg-white px-5 py-2.5 font-black text-primary shadow sm:flex">
        <Play className="h-4 w-4 fill-current" /> {item ? "Học tiếp" : "Bắt đầu"}
      </span>
    </Link>
  );
}

// ---------- Ôn lại câu sai (lặp lại ngắt quãng) ----------
export function ReviewCard({ due }) {
  if (!due) return null;
  return (
    <Link to="/on-lai-cau-sai" className="group flex items-center gap-4 rounded-[1.75rem] bg-gradient-to-r from-violet-500 to-fuchsia-500 p-5 text-white shadow-[0_16px_36px_-16px_rgba(139,92,246,0.7)] transition hover:-translate-y-0.5">
      <Img3D name="brain" className="h-14 w-14 text-white shrink-0 transition group-hover:scale-110 sm:h-16 sm:w-16" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-black uppercase tracking-wide text-white/80">Ôn thông minh · 5 phút</p>
        <p className="font-display text-xl font-black sm:text-2xl">Em có {due} câu cần ôn lại</p>
        <p className="text-sm font-semibold text-white/85">Ôn đúng những câu hay sai để nhớ chắc hơn</p>
      </div>
      <span className="hidden shrink-0 rounded-full bg-white px-5 py-2.5 font-black text-violet-600 shadow sm:block">Ôn ngay</span>
    </Link>
  );
}

// ---------- 3. Lối tắt ----------
export function QuickTiles({ gradeSlug }) {
  const base = gradeSlug ? `/lop/${gradeSlug}` : "/chon-lop";
  const tiles = [
    { to: gradeSlug ? `${base}/toan` : base, icon: "numbers", label: "Toán", tint: "from-sky-100 to-sky-200" },
    { to: gradeSlug ? `${base}/tieng-viet` : base, icon: "letters", label: "Tiếng Việt", tint: "from-orange-100 to-amber-200" },
    { to: "/kiem-tra", icon: "clipboard", label: "Kiểm tra", tint: "from-violet-100 to-violet-200" },
    { to: "/on-tap", icon: "brain", label: "Ôn tập", tint: "from-pink-100 to-pink-200" },
    { to: "/ban-dong-hanh", icon: "chat", label: "Trợ lý AI", tint: "from-emerald-100 to-emerald-200" },
    { to: "/doi-qua", icon: "gift", label: "Đổi quà", tint: "from-yellow-100 to-amber-200" },
  ];
  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
      {tiles.map((t) => (
        <Link
          key={t.label}
          to={t.to}
          className={cn("group flex flex-col items-center gap-1.5 rounded-3xl bg-gradient-to-br px-2 py-4 text-center transition hover:-translate-y-1 hover:shadow-lg", t.tint)}
        >
          <Img3D name={t.icon} className="h-12 w-12 transition duration-300 group-hover:scale-110 sm:h-14 sm:w-14" />
          <span className="font-display text-sm font-black sm:text-base" style={{ color: NAVY }}>
            {t.label}
          </span>
        </Link>
      ))}
    </div>
  );
}
