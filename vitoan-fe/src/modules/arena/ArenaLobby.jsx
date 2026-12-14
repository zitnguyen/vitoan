import { Swords, Crown, Users } from "../../components/ui/icons.jsx";
import { notificationService } from "../../api/services";
import Spinner from "../../components/ui/Spinner.jsx";
import { cn } from "../../lib/utils";
import { Img3D } from "../../lib/icons3d.jsx";
import NoticeItem, { NoticeIcon } from "../notifications/NoticeItem.jsx";
import { TierIcon, mmss, countdownText, challengeStatus, STATUS_ICON } from "./arenaUi.jsx";
import { ChallengePicker } from "./ChallengePicker.jsx";
import { Board } from "./Board.jsx";

export default function ArenaLobby({ acceptChallenge, allNotes, busy, cancelChallenge, declineChallenge, duelCardRef, duelOpen, error, friends, loadOverview, openDuelPicker, ov, setAllNotes, setDuelOpen, setSubjectId, setTab, setTarget, startChallenge, startLive, startSolo, subjectId, subjectName, subjects, tab, target, tier, user }) {
  return (
    <div className="page">
      {/* Hero: hạng + tiến độ */}
      <section className="relative overflow-clip rounded-[2.25rem] bg-gradient-to-br from-violet-600 via-indigo-600 to-sky-500 p-6 text-white shadow-elevation-2 sm:p-8">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-fuchsia-400/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center gap-4 sm:gap-6">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl sm:h-28 sm:w-28 sm:rounded-[2rem] bg-white/15 shadow-inner ring-2 ring-white/30">{tier ? <TierIcon tier={tier} className="h-10 w-10 sm:h-16 sm:w-16" /> : <Swords className="h-14 w-14 text-white" />}</div>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-white/70 sm:tracking-widest"><Swords className="h-5 w-5" /> Thi đấu đấu trường {user.grade.name}</p>
            <h1 className="font-display text-4xl font-black sm:text-5xl">{tier ? `Hạng ${tier.name}` : "Đấu trường"}</h1>
            {tier && (
              <div className="mt-3 max-w-md">
                <div className="h-3.5 overflow-clip rounded-full bg-white/20">
                  <div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-orange-400 transition-all duration-700" style={{ width: `${tier.progress}%` }} />
                </div>
                <p className="mt-1.5 text-sm font-bold text-white/85">
                  {ov.rating} điểm đấu trường · {tier.next ? `còn ${tier.next.need} điểm lên hạng ${tier.next.name}` : "hạng cao nhất"}
                </p>
              </div>
            )}
          </div>
          {ov && (
            <div className="grid w-full grid-cols-2 gap-3 sm:w-auto sm:grid-cols-4">
              {[
                { v: ov.stats.runs, l: "trận đã chơi" },
                { v: `${ov.stats.best}/${ov.config.questions}`, l: "điểm cao nhất" },
                { v: `${ov.stats.wins}-${ov.stats.losses}`, l: "thắng – thua" },
                { v: ov.stats.paidLeft, l: "lượt có thưởng" },
              ].map((s) => (
                <div key={s.l} className="rounded-2xl bg-white/15 px-4 py-3 text-center backdrop-blur">
                  <p className="font-display text-2xl font-black">{s.v}</p>
                  <p className="text-xs font-bold text-white/75">{s.l}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Chọn môn */}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <span className="font-display text-lg font-black text-slate-700">Môn thi đấu:</span>
        {subjects.map((s) => (
          <button key={s._id} type="button" onClick={() => setSubjectId(s._id)} className={cn("pill", subjectId === s._id && "pill-active")}>
            {s.name}
          </button>
        ))}
      </div>
      {error && <p className="mt-3 rounded-xl bg-red-50 px-4 py-2.5 font-semibold text-red-600">{error}</p>}

      {/* 3 chế độ chơi */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="flex flex-col rounded-[1.75rem] bg-white p-6 shadow-elevation-1">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100"><Img3D name="clock" className="h-8 w-8 text-emerald-600" /></span>
          <h2 className="mt-3 font-display text-2xl font-black text-slate-800">Đấu luyện nhanh</h2>
          <p className="mt-1 flex-1 text-slate-500">{ov?.config.questions || 10} câu ngẫu nhiên, mỗi câu {ov?.config.secondsPerQuestion || 20} giây. Trả lời liên tiếp đúng để có combo và điểm thưởng.</p>
          <button type="button" onClick={startSolo} disabled={busy || !subjectId} className="mt-4 rounded-full bg-primary px-6 py-3 font-display text-lg font-black text-white shadow-[0_4px_0_0_#049245] transition hover:-translate-y-0.5 disabled:opacity-60">
            {busy ? "Đang chuẩn bị..." : "Chơi ngay"}
          </button>
        </div>
        <div className="flex flex-col rounded-[1.75rem] bg-gradient-to-br from-rose-50 to-pink-50 p-6 shadow-elevation-1 ring-1 ring-rose-100">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-200"><Img3D name="users" className="h-8 w-8 text-rose-600" /></span>
          <h2 className="mt-3 font-display text-2xl font-black text-slate-800">Đấu trực tuyến</h2>
          <p className="mt-1 flex-1 text-slate-500">Ghép cặp với một bạn cùng lớp đang online. Hai bạn chơi cùng bộ câu hỏi, cùng lúc và thấy tiến độ của nhau thời gian thực.</p>
          <button type="button" onClick={startLive} disabled={busy || !subjectId} className="mt-4 rounded-full bg-rose-500 px-6 py-3 font-display text-lg font-black text-white shadow-[0_4px_0_0_#be123c] transition hover:-translate-y-0.5 disabled:opacity-60">
            {busy ? "Đang vào..." : "Tìm đối thủ"}
          </button>
        </div>

        <div ref={duelCardRef} className="flex flex-col rounded-[1.75rem] bg-white p-6 shadow-elevation-1">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-100"><Swords className="h-8 w-8 text-violet-600" /></span>
          <h2 className="mt-3 font-display text-2xl font-black text-slate-800">Đấu thách đấu</h2>
          <p className="mt-1 flex-1 text-slate-500">Em chơi trước, bạn được mời có {ov?.config.challengeHours || 24} giờ để nhận lời hoặc từ chối. Ai đúng nhiều và nhanh hơn thì thắng (+{ov?.config.duelReward?.win || 30} điểm xếp hạng).</p>
          <button type="button" onClick={openDuelPicker} disabled={!subjectId} className="mt-4 rounded-full bg-violet-600 px-6 py-3 font-display text-lg font-black text-white shadow-[0_4px_0_0_#5b21b6] transition hover:-translate-y-0.5 disabled:opacity-60">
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
        <section id="thach-dau-cho-em" className="mt-6 scroll-mt-32 rounded-[1.75rem] bg-white p-6 shadow-elevation-1 ring-2 ring-violet-200">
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
                  <button type="button" disabled={busy} onClick={() => declineChallenge(c)} className="rounded-full bg-white px-4 py-2 font-bold text-slate-500 ring-1 ring-slate-200 transition hover:text-slate-700 disabled:opacity-60">
                    {c.direct ? "Từ chối" : "Bỏ qua"}
                  </button>
                  <button type="button" disabled={busy} onClick={() => acceptChallenge(c)} className="rounded-full bg-violet-600 px-5 py-2 font-display font-black text-white shadow-[0_3px_0_0_#5b21b6] hover:-translate-y-0.5 disabled:opacity-60">
                    Nhận lời
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Thông báo đấu trường */}
      <section className="mt-6 rounded-[1.75rem] bg-white p-6 shadow-elevation-1">
        <h2 className="flex items-center gap-2 font-display text-xl font-black text-slate-800">
          Thông báo đấu trường
          {ov?.notifications?.some((n) => !n.read) && <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs font-black text-white">mới</span>}
        </h2>
        {!ov ? (
          <Spinner />
        ) : ov.notifications?.length ? (
          <>
          <div className="mt-3 grid gap-2 lg:grid-cols-2">
            {(allNotes ? ov.notifications : ov.notifications.slice(0, 4)).map((n) => (
              <NoticeItem key={n._id} n={n} onOpen={(item) => !item.read && notificationService.markRead(item._id).then(loadOverview).catch(() => {})} />
            ))}
          </div>
          {ov.notifications.length > 4 && (
            <button type="button" onClick={() => setAllNotes(!allNotes)} className="mt-3 text-sm font-black text-primary hover:underline">
              {allNotes ? "Thu gọn" : `Xem tất cả ${ov.notifications.length} thông báo`}
            </button>
          )}
          </>
        ) : (
          <p className="mt-3 text-sm font-semibold text-slate-400">Chưa có thông báo nào.</p>
        )}
      </section>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* Bảng xếp hạng */}
        <section className="rounded-[1.75rem] bg-white p-6 shadow-elevation-1">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-display text-xl font-black text-slate-800"><Crown className="h-7 w-7" /> Bảng xếp hạng {subjectName}</h2>
            <div className="flex rounded-full bg-slate-100 p-1">
              {[{ k: "week", l: "Tuần này" }, { k: "all", l: "Mọi thời đại" }].map((t) => (
                <button key={t.k} type="button" onClick={() => setTab(t.k)} className={cn("rounded-full px-4 py-1.5 font-bold transition", tab === t.k ? "bg-white text-slate-800 shadow" : "text-slate-500")}>
                  {t.l}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-4">
            <Board data={ov ? (tab === "week" ? ov.weekly : ov.allTime) : null} label={tab === "week" ? "trong tuần này" : "ở môn này"} />
          </div>
        </section>

        {/* Hạng & lịch sử thách đấu */}
        <div className="space-y-5">
          <section className="rounded-[1.75rem] bg-white p-6 shadow-elevation-1">
            <h2 className="flex items-center gap-2 font-display text-xl font-black text-slate-800"><Users className="h-7 w-7" /> Thách đấu của em</h2>
            {!ov ? (
              <Spinner />
            ) : ov.challenges.length === 0 ? (
              <p className="mt-3 text-sm font-semibold text-slate-400">Chưa có trận thách đấu nào. Hãy thách một người bạn!</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {ov.challenges.map((c) => (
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

          <section className="rounded-[1.75rem] bg-white p-6 shadow-elevation-1">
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
