import { useState } from "react";
import { Link } from "react-router-dom";
import { Play } from "../../components/ui/icons.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { cn } from "../../lib/utils";
import { Img3D } from "../../lib/icons3d.jsx";
import OwlMascot from "../../components/illustrations/OwlMascot.jsx";
import { NAVY } from "./homeUi.jsx";

export const GOAL_CHOICES = [{ n: 3, label: "Nhẹ nhàng" }, { n: 5, label: "Đều đặn" }, { n: 10, label: "Thử thách" }];

// ---------- Vòng tròn mục tiêu hôm nay ----------
export function GoalRing({ value, goal, size = "h-16 w-16", small = false }) {
  const pct = Math.min(1, value / goal);
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className={cn("relative shrink-0", size)}>
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
        <circle cx="40" cy="40" r={r} stroke="#e2e8f0" strokeWidth="9" fill="none" />
        <circle cx="40" cy="40" r={r} stroke="url(#goalGrad)" strokeWidth="9" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className="transition-[stroke-dashoffset] duration-700" />
        <defs>
          <linearGradient id="goalGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#22c55e" />
            <stop offset="100%" stopColor="#2563eb" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {pct >= 1 ? <Img3D name="check" className={small ? "h-6 w-6" : "h-7 w-7"} /> : <span className={cn("font-display font-black", small ? "text-sm" : "text-lg")} style={{ color: NAVY }}>{value}/{goal}</span>}
      </div>
    </div>
  );
}

// ---------- 1. Lời chào (một thanh gọn: chào + chuỗi ngày + điểm + mục tiêu) ----------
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
      ? `Em đã học ${streak} ngày liên tiếp, giữ lửa nhé!`
      : `Mỗi ngày ${DAILY_GOAL} bài luyện tập nhỏ, em sẽ tiến bộ rất nhanh!`;
  const chip = "flex items-center gap-2 rounded-full bg-slate-50 py-1.5 pl-2 pr-4 ring-1 ring-slate-200";

  return (
    <section className="relative z-10 rounded-[1.25rem] bg-white px-4 py-3 shadow-elevation-1 sm:px-6">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
          <OwlMascot className="h-14 w-14 shrink-0" />
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-black leading-tight sm:truncate" style={{ color: NAVY }}>
              {hi}, {firstName} ơi!
            </h1>
            <p className="text-sm font-semibold text-slate-600">{say}</p>
          </div>
        </div>

        <div className="relative flex flex-wrap items-center gap-2 sm:gap-3">
          <div className={chip} title="Số ngày học liên tiếp">
            <Img3D name="fire" className="h-8 w-8" />
            <span className="font-display text-lg font-black text-orange-600">{streak}</span>
            <span className="text-sm font-bold text-slate-600">ngày</span>
          </div>
          <button type="button" onClick={() => setGoalOpen((o) => !o)} title="Bấm để xem mục tiêu hôm nay" className={cn(chip, "transition hover:bg-white hover:ring-slate-300")}>
            <GoalRing value={Math.min(today, DAILY_GOAL)} goal={DAILY_GOAL} size="h-11 w-11" small />
            <span className="text-sm font-bold text-slate-600">hôm nay</span>
          </button>
          {goalOpen && (
            <div className="absolute right-0 top-full z-20 mt-3 w-72 animate-pop-in overflow-clip rounded-3xl bg-white text-left shadow-[0_24px_60px_-20px_rgba(11,35,64,0.45)] ring-1 ring-slate-100">
              <div className="flex items-center gap-3 bg-gradient-to-br from-sky-50 to-blue-50 px-4 py-4">
                <GoalRing value={Math.min(today, DAILY_GOAL)} goal={DAILY_GOAL} />
                <div className="min-w-0">
                  <p className="font-display text-lg font-black" style={{ color: NAVY }}>
                    Mục tiêu hôm nay
                  </p>
                  <p className="text-sm font-semibold text-slate-600">
                    {today >= DAILY_GOAL ? "Xong rồi, giỏi quá!" : `Còn ${DAILY_GOAL - today} bài luyện tập nữa`}
                  </p>
                </div>
              </div>
              <div className="p-4">
                <p className="text-sm font-bold text-slate-500">Mỗi ngày em muốn làm mấy bài?</p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {GOAL_CHOICES.map((g) => (
                    <button
                      key={g.n}
                      type="button"
                      onClick={() => updatePreferences({ dailyGoal: g.n }).catch(() => {})}
                      className={cn(
                        "rounded-2xl py-2 text-center ring-2 transition",
                        DAILY_GOAL === g.n ? "bg-blue-50 text-primary-dark ring-primary" : "bg-white text-slate-600 ring-slate-100 hover:ring-slate-300"
                      )}
                    >
                      <span className="block font-display text-2xl font-black leading-none">{g.n}</span>
                      <span className="mt-1 block text-xs font-bold">{g.label}</span>
                    </button>
                  ))}
                </div>
                <Link to="/nhiem-vu" className="mt-4 block rounded-full bg-primary py-2.5 text-center font-black text-white shadow-[0_4px_0_0_#1d4ed8] hover:bg-primary-dark">
                  Xem nhiệm vụ
                </Link>
              </div>
            </div>
          )}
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
      className="group relative flex items-center gap-4 overflow-clip rounded-[1.25rem] bg-gradient-to-r from-primary to-sky-500 p-4 text-white shadow-[0_16px_36px_-16px_rgba(37,99,235,0.7)] transition hover:-translate-y-0.5"
    >
      <div aria-hidden className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/15" />
      <Img3D name="rocket" className="relative h-12 w-12 text-white shrink-0 transition group-hover:-translate-y-1 group-hover:rotate-6 sm:h-14 sm:w-14" />
      <div className="relative min-w-0 flex-1">
        <p className="text-sm font-extrabold uppercase tracking-wider text-white/80">{item ? item.sub : "Bắt đầu hành trình"}</p>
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

// ---------- Ôn lại câu sai (lặp lại ngắt quãng): hàng mảnh, việc phụ so với "Học tiếp" ----------
export function ReviewCard({ due }) {
  if (!due) return null;
  return (
    <Link to="/on-lai-cau-sai" className="group flex items-center gap-3 rounded-[1.5rem] bg-white px-4 py-3 shadow-elevation-1 ring-1 ring-violet-200 transition hover:-translate-y-0.5">
      <Img3D name="brain" className="h-11 w-11 shrink-0" />
      <p className="min-w-0 flex-1 font-display text-lg font-black text-violet-700">
        Em có {due} câu cần ôn lại <span className="hidden text-sm font-bold text-slate-500 sm:inline">· 5 phút</span>
      </p>
      <span className="shrink-0 rounded-full bg-violet-600 px-5 py-2 font-black text-white shadow-[0_3px_0_0_#5b21b6]">Ôn ngay</span>
    </Link>
  );
}

// ---------- 3. "Em muốn làm gì?" : các việc chính, nút to cho bé dễ bấm ----------
export function QuickTiles({ gradeSlug, claimable = 0 }) {
  const base = gradeSlug ? `/lop/${gradeSlug}` : "/chon-lop";
  // Đủ các chức năng chính theo luồng của bé: học → ôn → kiểm tra → thi đấu → nhận thưởng.
  // "note" là việc đang chờ bé làm, hiện thành chấm số đỏ để bé biết bấm vào đâu trước.
  const tiles = [
    { to: gradeSlug ? `${base}/toan` : base, icon: "numbers", label: "Học Toán", sub: "Bài học và luyện tập", tint: "from-sky-100 to-sky-200" },
    { to: gradeSlug ? `${base}/tieng-viet` : base, icon: "letters", label: "Học Tiếng Việt", sub: "Bài học và luyện tập", tint: "from-orange-100 to-amber-200" },
    { to: "/on-tap", icon: "brain", label: "Ôn tập", sub: "Làm lại các câu đã sai", tint: "from-pink-100 to-pink-200" },
    { to: "/kiem-tra", icon: "clipboard", label: "Kiểm tra", sub: "Thử sức sau khi học", tint: "from-violet-100 to-violet-200" },
    { to: "/dau-truong", icon: "trophy", label: "Đấu trường", sub: "Thi đấu với bạn", tint: "from-yellow-100 to-amber-200" },
    { to: "/nhiem-vu", icon: "target", label: "Nhiệm vụ", sub: claimable > 0 ? `${claimable} phần thưởng chờ nhận` : "Làm mỗi ngày nhận điểm", tint: "from-rose-100 to-orange-200", note: claimable },
    { to: "/doi-qua", icon: "gift", label: "Đổi quà", sub: "Dùng điểm lấy quà", tint: "from-emerald-100 to-emerald-200" },
    { to: "/ban-dong-hanh", icon: "chat", label: "Trợ lý AI", sub: "Hỏi khi chưa hiểu bài", tint: "from-indigo-100 to-sky-200" },
  ];
  return (
    <section>
      <h2 className="mb-2 font-display text-xl font-black" style={{ color: NAVY }}>Em muốn làm gì hôm nay?</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <Link
            key={t.label}
            to={t.to}
            className="group relative flex min-h-[4.75rem] items-center gap-3 rounded-[1.25rem] bg-white px-3 py-2.5 shadow-elevation-1 ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:ring-primary/40 hover:shadow-elevation-2 active:translate-y-0"
          >
            <span className={cn("flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br", t.tint)}>
              <Img3D name={t.icon} className="h-10 w-10 transition duration-300 group-hover:scale-110" />
            </span>
            <span className="min-w-0">
              <span className="block font-display text-lg font-black leading-tight" style={{ color: NAVY }}>
                {t.label}
              </span>
              <span className={cn("mt-0.5 block text-sm font-bold leading-snug", t.note > 0 ? "text-rose-600" : "text-slate-500")}>{t.sub}</span>
            </span>
            {t.note > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-rose-500 px-1.5 text-xs font-black text-white tnum ring-2 ring-white">
                {t.note > 99 ? "99+" : t.note}
              </span>
            )}
          </Link>
        ))}
      </div>
    </section>
  );
}
