import { Swords, Clock, Trophy, RotateCcw, Flame, Crown, Gem } from "../../components/ui/icons.jsx";
import OwlMascot from "../../components/illustrations/OwlMascot.jsx";
import { cn } from "../../lib/utils";
import { Img3D } from "../../lib/icons3d.jsx";
import { TierIcon, mmss } from "./arenaUi.jsx";
import { Board } from "./Board.jsx";

export default function MatchResult({ banner, loadOverview, marks, ov, result, setOv, setPhase }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
      <div className="min-w-0">
      <div className={cn("relative overflow-clip rounded-[2rem] bg-gradient-to-br p-7 text-center text-white shadow-elevation-2", banner.cls)}>
        <div aria-hidden className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-white/15 blur-2xl" />
        <OwlMascot className="mx-auto h-24 w-24 drop-shadow-lg" covering={result.score < 4} />
        <p className="mt-2 font-display text-3xl font-black">{banner.text}</p>
        <p className="font-semibold text-white/85">{banner.sub}</p>
        <p className="mt-3 font-display text-7xl font-black drop-shadow">
          {result.score}
          <span className="text-3xl text-white/70">/{result.total}</span>
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-2 text-sm font-bold">
          <span className="flex items-center gap-1 rounded-full bg-white/20 px-3 py-1"><Clock className="h-4 w-4" /> {mmss(result.durationSeconds)}</span>
          <span className="flex items-center gap-1 rounded-full bg-white/20 px-3 py-1"><Flame className="h-4 w-4" /> Combo tốt nhất x{result.maxCombo}</span>
          {result.weeklyRank && <span className="flex items-center gap-1 rounded-full bg-white/20 px-3 py-1"><Trophy className="h-4 w-4" /> Hạng {result.weeklyRank} tuần này</span>}
        </div>
      </div>

      {result.tierUp && (
        <div className="mt-4 rounded-3xl bg-gradient-to-r from-amber-100 to-yellow-50 p-5 text-center ring-2 ring-amber-300">
          <TierIcon tier={result.tierUp} className="mx-auto h-14 w-14" />
          <p className="mt-1 font-display text-2xl font-black text-amber-700">Lên hạng {result.tierUp.name}!</p>
        </div>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="rounded-3xl bg-white p-5 shadow-elevation-1">
          <p className="font-display text-lg font-black text-slate-800">Điểm xếp hạng +{result.gain}</p>
          <ul className="mt-2 space-y-1 text-sm font-semibold text-slate-600">
            <li className="flex justify-between"><span>Câu đúng</span><b>+{result.breakdown.correct}</b></li>
            {result.breakdown.combo > 0 && <li className="flex justify-between"><span>Thưởng combo</span><b>+{result.breakdown.combo}</b></li>}
            {result.breakdown.speed > 0 && <li className="flex justify-between"><span>Trả lời nhanh</span><b>+{result.breakdown.speed}</b></li>}
            {result.breakdown.perfect > 0 && <li className="flex justify-between"><span>Tuyệt đối 10/10</span><b>+{result.breakdown.perfect}</b></li>}
            {result.breakdown.duel > 0 && <li className="flex justify-between"><span>Thưởng thách đấu</span><b>+{result.breakdown.duel}</b></li>}
          </ul>
          <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-sky-50 px-3 py-2 text-sm font-bold text-sky-700">
            <Gem className="h-5 w-5" />
            {result.pointsEarned > 0 ? `+${result.pointsEarned} điểm thưởng vào ví` : "Hôm nay đã hết lượt có thưởng"}
            {result.paidLeft > 0 && <span className="ml-auto text-xs text-sky-500">còn {result.paidLeft} lượt có thưởng</span>}
          </p>
        </div>
        <div className="rounded-3xl bg-white p-5 shadow-elevation-1">
          <p className="font-display text-lg font-black text-slate-800">
            Hạng {result.tier.name} · {result.rating} điểm
          </p>
          <div className="mt-3 h-3 overflow-clip rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-gradient-to-r from-violet-400 to-indigo-500 transition-all duration-700" style={{ width: `${result.tier.progress}%` }} />
          </div>
          <p className="mt-2 text-sm font-semibold text-slate-500">
            {result.tier.next ? `Còn ${result.tier.next.need} điểm nữa để lên hạng ${result.tier.next.name}` : "Em đang ở hạng cao nhất!"}
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {marks.map((m, i) => (
              <span key={i} className={cn("flex h-7 w-7 items-center justify-center rounded-full text-xs font-black text-white", m ? "bg-emerald-500" : "bg-rose-400")}>{i + 1}</span>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => { setPhase("lobby"); setOv(null); loadOverview(); }} className="rounded-full bg-primary px-8 py-3 font-display text-lg font-black text-white shadow-[0_4px_0_0_#049245] transition hover:-translate-y-0.5">
          <RotateCcw className="mr-1 inline h-5 w-5" /> Về sảnh đấu trường
        </button>
      </div>
      </div>

      {/* Cột phải: bảng xếp hạng tuần để thấy ngay mình đứng đâu */}
      <aside className="space-y-5">
        <section className="rounded-[1.75rem] bg-white p-6 shadow-elevation-1">
          <h2 className="flex items-center gap-2 font-display text-xl font-black text-slate-800"><Crown className="h-7 w-7" /> Bảng xếp hạng tuần này</h2>
          <div className="mt-4">
            <Board data={ov ? { top: ov.weekly.top.slice(0, 5), me: ov.weekly.me } : null} label="trong tuần này" />
          </div>
        </section>
        <section className="rounded-[1.75rem] bg-gradient-to-br from-violet-50 to-sky-50 p-6 shadow-elevation-1">
          <p className="font-display text-lg font-black text-slate-800">Muốn lên hạng nhanh hơn?</p>
          <ul className="mt-2 space-y-1.5 text-sm font-semibold text-slate-600">
            <li className="flex items-center gap-2"><Img3D name="fire" className="h-5 w-5" /> Trả lời đúng liên tiếp để có combo (+5 mỗi câu từ combo x3)</li>
            <li className="flex items-center gap-2"><Img3D name="clock" className="h-5 w-5" /> Trả lời nhanh, trung bình dưới 8 giây mỗi câu (+10)</li>
            <li className="flex items-center gap-2"><Swords className="h-5 w-5 text-violet-500" /> Đấu thách đấu: thắng được thêm +30 điểm</li>
          </ul>
        </section>
      </aside>
    </div>
  );
}
