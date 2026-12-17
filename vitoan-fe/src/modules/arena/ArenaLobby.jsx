import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Swords, Crown, Users } from "../../components/ui/icons.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import { cn } from "../../lib/utils";
import { Img3D } from "../../lib/icons3d.jsx";
import { NoticeIcon } from "../notifications/NoticeItem.jsx";
import { TierIcon, mmss, countdownText, challengeStatus, STATUS_ICON } from "./arenaUi.jsx";
import { ChallengePicker } from "./ChallengePicker.jsx";
import { Board } from "./Board.jsx";
import RankPanel from "./RankPanel.jsx";
import HistoryDialog from "./HistoryDialog.jsx";
import Tabs from "../../components/ui/Tabs.jsx";

export default function ArenaLobby({ acceptChallenge, allNotes, busy, cancelChallenge, declineChallenge, duelCardRef, duelOpen, friends, loadOverview, openDuelPicker, ov, setAllNotes, setDuelOpen, setSubjectId, setTarget, startChallenge, startLive, startSolo, subjectId, subjectName, subjects, switching, target, tier, user }) {
  const [params, setParams] = useSearchParams();
  const fromUrl = params.get("lichsu");
  const [historyFilter, setHistoryFilter] = useState(["all", "solo", "live", "duel"].includes(fromUrl) ? fromUrl : null); // null = đóng; "all" | "duel" = mở lịch sử
  return (
    <div className="page">
      <RankPanel ov={ov} tier={tier} onOpenHistory={setHistoryFilter} />
      {historyFilter && <HistoryDialog initialFilter={historyFilter} onClose={() => { setHistoryFilter(null); if (fromUrl) setParams({}, { replace: true }); }} />}

      {/* Chọn môn */}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <span className="font-display text-lg font-black text-slate-800">Môn thi đấu</span>
        <Tabs value={subjectId} onChange={setSubjectId} items={subjects.map((s) => ({ key: s._id, label: s.name }))} />
      </div>

      {/* 3 chế độ chơi */}
      <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="flex flex-col rounded-[1.25rem] bg-white p-5 shadow-elevation-1">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100"><Img3D name="clock" className="h-8 w-8 text-emerald-600" /></span>
          <h2 className="mt-2.5 font-display text-xl font-black text-slate-800">Đấu luyện nhanh</h2>
          <p className="mt-1 flex-1 text-sm font-semibold text-slate-500">{ov?.config.questions || 10} câu, {ov?.config.secondsPerQuestion || 20} giây mỗi câu</p>
          <button type="button" onClick={startSolo} disabled={busy || !subjectId} className={cn("mt-4 rounded-full bg-primary px-6 py-2.5 font-display text-lg font-black text-white shadow-[0_4px_0_0_#1d4ed8] transition hover:-translate-y-0.5", (busy === "solo" || !subjectId) && "opacity-60")}>
            {busy === "solo" ? "Đang chuẩn bị..." : "Chơi ngay"}
          </button>
        </div>
        <div className="flex flex-col rounded-[1.25rem] bg-gradient-to-br from-rose-50 to-pink-50 p-5 shadow-elevation-1 ring-1 ring-rose-100">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-200"><Img3D name="users" className="h-8 w-8 text-rose-600" /></span>
          <h2 className="mt-2.5 font-display text-xl font-black text-slate-800">Đấu trực tuyến</h2>
          <p className="mt-1 flex-1 text-sm font-semibold text-slate-500">Ghép cặp với một bạn cùng lớp</p>
          <button type="button" onClick={startLive} disabled={busy || !subjectId} className={cn("mt-4 rounded-full bg-rose-500 px-6 py-2.5 font-display text-lg font-black text-white shadow-[0_4px_0_0_#be123c] transition hover:-translate-y-0.5", (busy === "live" || !subjectId) && "opacity-60")}>
            {busy === "live" ? "Đang vào..." : "Tìm đối thủ"}
          </button>
        </div>

        <div ref={duelCardRef} className="flex flex-col rounded-[1.25rem] bg-white p-5 shadow-elevation-1">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100"><Swords className="h-8 w-8 text-violet-600" /></span>
          <h2 className="mt-2.5 font-display text-xl font-black text-slate-800">Đấu thách đấu</h2>
          <p className="mt-1 flex-1 text-sm font-semibold text-slate-500">Bạn có {ov?.config.challengeHours || 24} giờ để nhận lời · thắng +{ov?.config.duelReward?.win ?? 30} điểm hạng</p>
          <button type="button" onClick={openDuelPicker} disabled={!subjectId} className="mt-4 rounded-full bg-violet-600 px-6 py-2.5 font-display text-lg font-black text-white shadow-[0_4px_0_0_#5b21b6] transition hover:-translate-y-0.5 disabled:opacity-60">
            Chọn bạn thách đấu
          </button>
          {duelOpen && (
            <ChallengePicker
              friends={friends}
              target={target}
              setTarget={setTarget}
              subjectName={subjectName}
              hours={ov?.config.challengeHours}
              busy={busy}
              onSend={startChallenge}
              onClose={() => setDuelOpen(false)}
            />
          )}
        </div>

      </div>

      {/* Thách đấu đang chờ em */}
      {ov?.incoming?.length > 0 && (
        <section id="thach-dau-cho-em" className="mt-6 scroll-mt-32 rounded-[1.25rem] bg-white p-6 shadow-elevation-1 ring-2 ring-violet-200">
          <h2 className="flex items-center gap-2 font-display text-xl font-black text-slate-800"><Swords className="h-7 w-7" /> Thách đấu đang chờ em ({ov.incoming.length})</h2>
          <ul className="mt-3 space-y-2">
            {ov.incoming.map((c) => (
              <li key={c._id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-violet-50 px-4 py-3">
                <Img3D name={c.direct ? "target" : "users"} className="h-7 w-7" />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-slate-800">
                    {c.creator.name} {c.direct ? "thách đấu riêng em" : "thách cả lớp"} · {c.subject}
                  </p>
                  <p className="text-sm font-semibold text-slate-500">
                    Điểm cần vượt: {c.creatorScore}/{ov.config.questions} trong {mmss(c.creatorSeconds || 0)} · còn <span className="text-violet-700">{countdownText(c.expiresAt)}</span> để trả lời
                  </p>
                  <p className="text-xs font-semibold text-slate-400">Nhận lời thì em chơi ngay, cần xong trong {ov.config.playMinutes} phút.</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button type="button" disabled={busy} onClick={() => declineChallenge(c)} className="rounded-full bg-white px-4 py-2 font-bold text-slate-500 ring-1 ring-slate-200 transition hover:text-slate-700">
                    {c.direct ? "Từ chối" : "Bỏ qua"}
                  </button>
                  <button type="button" disabled={busy} onClick={() => acceptChallenge(c)} className="rounded-full bg-violet-600 px-5 py-2 font-display font-black text-white shadow-[0_3px_0_0_#5b21b6] hover:-translate-y-0.5">
                    Nhận lời
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-6 grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* Bảng xếp hạng */}
        <section className="rounded-[1.25rem] bg-white p-6 shadow-elevation-1">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-display text-xl font-black text-slate-800"><Crown className="h-7 w-7" /> Bảng xếp hạng tuần{subjectName ? ` · ${subjectName}` : ""}</h2>
          </div>
          <div className="mt-4">
            <div className={cn("transition-opacity duration-200", switching && "pointer-events-none opacity-40")} aria-busy={switching}>
              <Board data={ov ? ov.weekly : null} label="trong tuần này" />
            </div>
          </div>
        </section>

        {/* Hạng & lịch sử thách đấu */}
        <div className="space-y-5">
          <section className="rounded-[1.25rem] bg-white p-6 shadow-elevation-1">
            <h2 className="flex items-center gap-2 font-display text-xl font-black text-slate-800"><Users className="h-7 w-7" /> Thách đấu của em</h2>
            {!ov ? (
              <Spinner />
            ) : ov.challenges.length === 0 ? (
              <p className="mt-3 text-sm font-semibold text-slate-400">Chưa có trận thách đấu nào. Hãy thách một người bạn!</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {ov.challenges.slice(0, 5).map((c) => (
                  <li key={c._id} className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5 text-sm">
                    <NoticeIcon icon={c.result === "win" ? "trophy" : c.result === "lose" ? "lose" : c.result === "draw" ? "draw" : STATUS_ICON[c.status] || "clock"} className="h-9 w-9" />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-bold text-slate-700">
                        {c.live ? `Đấu trực tuyến với ${c.vs}` : c.iAmCreator ? `Em thách ${c.direct ? c.vs : "cả lớp"}` : `${c.vs} thách em`}
                      </span>
                      <span className="block text-xs font-semibold text-slate-400">
                        {challengeStatus(c)}
                        {c.subject ? ` · ${c.subject}` : ""}
                      </span>
                    </span>
                    {c.status === "open" && c.iAmCreator && (
                      <button type="button" onClick={() => cancelChallenge(c)} className="shrink-0 rounded-full px-2.5 py-1 text-xs font-bold text-slate-400 ring-1 ring-slate-200 transition hover:text-rose-500 hover:ring-rose-200">
                        Huỷ
                      </button>
                    )}
                    {c.status === "done" && (
                      <span className={cn("shrink-0 font-display text-base font-black", c.result === "win" ? "text-emerald-600" : c.result === "lose" ? "text-rose-500" : "text-sky-600")}>
                        {c.myScore} – {c.theirScore}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-[1.25rem] bg-white p-6 shadow-elevation-1">
            <h2 className="font-display text-xl font-black text-slate-800">Các hạng</h2>
            <ul className="mt-3 space-y-1.5">
              {(ov?.tiers || []).map((t) => (
                <li key={t.key} className={cn("flex items-center gap-3 rounded-xl px-3 py-2", ov?.tier.key === t.key ? "bg-primary/10 ring-2 ring-primary/30" : "bg-slate-50")}>
                  <TierIcon tier={t} className="h-7 w-7" />
                  <span className="flex-1 font-bold text-slate-700">{t.name}</span>
                  <span className="text-sm font-semibold text-slate-400">từ {t.min} điểm</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
