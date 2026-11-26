import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useLockScroll from "../../lib/useLockScroll.js";
import { ChoiceImage } from "../../components/quiz/QuestionImage.jsx";
import QuestionStage, { choiceGridClass, hasChoiceImages } from "../../components/quiz/QuestionStage.jsx";
import { useDialog } from "../../context/DialogContext.jsx";
import { Navigate, useSearchParams } from "react-router-dom";
import { Swords, Clock, Trophy, RotateCcw, Flame, Crown, Users, Gem, Target, ChevronLeft } from "../../components/ui/icons.jsx";
import { arenaService, subjectService, notificationService } from "../../api/services";
import { useAuth } from "../../context/AuthContext.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import OwlMascot from "../../components/illustrations/OwlMascot.jsx";
import { playCorrectSound, playWrongSound } from "../../lib/sound.js";
import { speakQuestionText, stopSpeaking } from "../../lib/speech.js";
import { cn } from "../../lib/utils";
import { Img3D } from "../../lib/icons3d.jsx";
import UserAvatar from "../../components/common/UserAvatar.jsx";
import { Search, X } from "lucide-react";
import NoticeItem, { NoticeIcon } from "../../components/notifications/NoticeItem.jsx";

// Huy hiệu hạng: cùng một icon huy chương, màu theo hạng (dữ liệu hạng lấy từ API, dùng tên/khoá hạng).
const TIER_COLOR = { bronze: "text-amber-700", silver: "text-slate-400", gold: "text-amber-400", platinum: "text-cyan-400", diamond: "text-sky-400", master: "text-violet-500" };
const TIER_BY_NAME = { "Đồng": "bronze", "Bạc": "silver", "Vàng": "gold", "Bạch kim": "platinum", "Kim cương": "diamond", "Cao thủ": "master" };
function TierIcon({ tier, className = "h-6 w-6" }) {
  const key = TIER_COLOR[tier?.key] ? tier.key : TIER_BY_NAME[tier?.name];
  return <Img3D name="medal" className={cn(className, TIER_COLOR[key] || "text-amber-500")} />;
}
const RANK_COLOR = ["text-amber-400", "text-slate-400", "text-amber-700"];

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const NEXT_DELAY = 1500;

const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

function countdownText(endsAt) {
  const ms = new Date(endsAt).getTime() - Date.now();
  if (ms <= 0) return "sắp hết giờ";
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  if (d > 0) return `${d} ngày ${h} giờ`;
  if (h > 0) return `${h} giờ ${m} phút`;
  return `${Math.max(1, m)} phút`;
}

// Trạng thái một lời thách đấu trong mục "Thách đấu của em".
function challengeStatus(c) {
  if (c.status === "done") {
    const r = c.result === "win" ? "Thắng" : c.result === "lose" ? "Thua" : "Hoà";
    return c.forfeit ? `${r} · ${c.result === "win" ? "bạn ấy bỏ dở" : "em bỏ dở"}` : r;
  }
  if (c.status === "open") return c.iAmCreator ? `Chờ ${c.direct ? "bạn ấy" : "cả lớp"} nhận lời · còn ${countdownText(c.expiresAt)}` : `Chờ em trả lời · còn ${countdownText(c.expiresAt)}`;
  if (c.status === "accepted") return c.iAmCreator ? "Bạn ấy đang chơi" : `Em đang chơi dở · hạn ${countdownText(c.expiresAt)}`;
  if (c.status === "declined") return c.iAmCreator ? "Bạn ấy đã từ chối" : "Em đã từ chối";
  if (c.status === "expired") return c.live ? "Không có kết quả · cả hai chưa chơi xong" : "Hết hạn, chưa ai nhận";
  if (c.status === "cancelled") return "Đã huỷ lời mời";
  return "";
}
const STATUS_ICON = { open: "clock", accepted: "swords", declined: "lose", expired: "clock", cancelled: "clock" };

// ---------- Hộp chọn bạn để thách đấu ----------
function ChallengePicker({ friends, target, setTarget, subjectName, hours = 24, busy, onSend, onClose }) {
  const [q, setQ] = useState("");
  const norm = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
  const list = (friends || []).filter((f) => norm(f.name).includes(norm(q.trim())));
  const picked = (friends || []).find((f) => f.id === target);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const row = (active) =>
    cn(
      "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition",
      active ? "bg-violet-50 ring-2 ring-violet-400" : "hover:bg-slate-50"
    );
  const radio = (active) => (
    <span className={cn("ml-auto flex h-5 w-5 shrink-0 items-center justify-center rounded-full ring-2", active ? "bg-violet-600 ring-violet-600" : "ring-slate-300")}>
      {active && <span className="h-2 w-2 rounded-full bg-white" />}
    </span>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Chọn bạn để thách đấu" className="flex max-h-[88vh] w-full max-w-md flex-col rounded-t-3xl bg-white shadow-elevation-3 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 pb-4 pt-5">
          <div>
            <p className="font-display text-xl font-black text-slate-800">Thách đấu bạn</p>
            <p className="text-sm font-semibold text-slate-500">{subjectName ? `Môn ${subjectName} · ` : ""}10 câu, em chơi trước</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-5 pt-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm tên bạn…"
              className="w-full rounded-full border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 font-semibold outline-none transition focus:border-violet-400 focus:bg-white"
            />
          </div>
        </div>

        <div className="mt-3 min-h-0 flex-1 overflow-y-auto px-3 pb-2">
          {!q && (
            <button type="button" onClick={() => setTarget("")} className={row(!target)}>
              <NoticeIcon icon="megaphone" className="h-10 w-10" />
              <span className="min-w-0">
                <span className="block font-bold text-slate-800">Cả lớp</span>
                <span className="block text-xs font-semibold text-slate-400">Bạn nào nhận trước thì đấu với em</span>
              </span>
              {radio(!target)}
            </button>
          )}
          {!friends ? (
            <div className="py-6"><Spinner /></div>
          ) : list.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm font-semibold text-slate-400">{q ? "Không tìm thấy bạn nào." : "Lớp chưa có bạn nào khác."}</p>
          ) : (
            <>
              {!q && <p className="px-3 pb-1 pt-3 text-xs font-black uppercase tracking-wider text-slate-400">Bạn cùng lớp ({friends.length})</p>}
              {list.map((f) => (
                <button key={f.id} type="button" onClick={() => setTarget(f.id)} className={row(target === f.id)}>
                  <UserAvatar user={{ _id: f.id, fullName: f.name, avatarUrl: f.avatarUrl, equippedFrame: f.equippedFrame }} size="h-10 w-10" decoSize="text-xs" showVip={false} />
                  <span className="min-w-0 truncate font-bold text-slate-800">{f.name}</span>
                  {radio(target === f.id)}
                </button>
              ))}
            </>
          )}
        </div>

        <div className="border-t border-slate-100 p-4">
          <p className="mb-3 text-center text-xs font-semibold text-slate-500">
            Sau khi em chơi xong, {picked ? "bạn ấy" : "các bạn"} có {hours} giờ để nhận lời hoặc từ chối. Quá hạn lời mời tự đóng.
          </p>
          <button type="button" onClick={onSend} disabled={busy} className="w-full rounded-full bg-violet-600 px-6 py-3 font-display text-lg font-black text-white shadow-[0_4px_0_0_#5b21b6] transition hover:-translate-y-0.5 disabled:opacity-60">
            {busy ? "Đang tạo trận…" : picked ? `Thách đấu ${picked.name}` : "Thách đấu cả lớp"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------- Bảng xếp hạng ----------
function Board({ data, label }) {
  if (!data) return <Spinner />;
  const { top, me } = data;
  if (top.length === 0) return <p className="py-6 text-center font-semibold text-slate-400">Chưa ai thi đấu {label} — em hãy là người đầu tiên!</p>;
  const meInTop = top.some((r) => r.isMe);
  return (
    <ol className="space-y-2">
      {top.map((r) => (
        <li
          key={r.student}
          className={cn(
            "flex items-center gap-3 rounded-2xl px-3 py-2.5",
            r.isMe ? "bg-primary/10 ring-2 ring-primary/30" : r.rank <= 3 ? "bg-amber-50" : "bg-slate-50"
          )}
        >
          <span className="flex w-8 justify-center font-display text-xl font-black text-slate-500">{r.rank <= 3 ? <Img3D name="medal" className={cn("h-7 w-7", RANK_COLOR[r.rank - 1])} /> : r.rank}</span>
          <span className="min-w-0 flex-1 truncate font-bold text-slate-800">
            {r.name}
            {r.isMe && <span className="ml-1 text-primary"> (em)</span>}
          </span>
          <span className="font-display text-lg font-black text-emerald-600">
            {r.score}/{r.totalQuestions}
          </span>
          <span className="flex w-20 items-center justify-end gap-1 font-semibold text-slate-500">
            <Clock className="h-4 w-4" />
            {mmss(r.durationSeconds)}
          </span>
        </li>
      ))}
      {me && !meInTop && (
        <li className="mt-1 flex items-center gap-3 rounded-2xl bg-primary/10 px-3 py-2.5 ring-2 ring-primary/30">
          <span className="w-8 text-center font-display text-xl font-black text-slate-500">{me.rank}</span>
          <span className="flex-1 font-bold text-slate-800">Em</span>
          <span className="font-display text-lg font-black text-emerald-600">
            {me.score}/{me.totalQuestions}
          </span>
          <span className="flex w-20 items-center justify-end gap-1 font-semibold text-slate-500">
            <Clock className="h-4 w-4" />
            {mmss(me.durationSeconds)}
          </span>
        </li>
      )}
    </ol>
  );
}

// ---------- Vòng đếm ngược ----------
function TimerRing({ remaining, total }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, remaining / total);
  const low = remaining <= 5;
  return (
    <div className={cn("relative h-16 w-16 shrink-0", low && "animate-pulse")}>
      <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90">
        <circle cx="32" cy="32" r={r} stroke="#e2e8f0" strokeWidth="7" fill="none" />
        <circle cx="32" cy="32" r={r} stroke={low ? "#ef4444" : "#00b14f"} strokeWidth="7" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
      </svg>
      <span className={cn("absolute inset-0 flex items-center justify-center font-display text-2xl font-black", low ? "text-red-500" : "text-slate-800")}>{Math.ceil(remaining)}</span>
    </div>
  );
}

export default function ArenaPage() {
  const { user, refreshUser } = useAuth();
  const dialog = useDialog();
  const [subjects, setSubjects] = useState([]);
  const [subjectId, setSubjectId] = useState("");
  const [ov, setOv] = useState(null);
  const [tab, setTab] = useState("week");
  const [phase, setPhase] = useState("lobby"); // lobby | play | result
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [friends, setFriends] = useState(null);
  const [duelOpen, setDuelOpen] = useState(false);
  const [target, setTarget] = useState("");
  const [oppLabel, setOppLabel] = useState(""); // tên người thách khi em nhận một lời thách đấu
  const [searchParams, setSearchParams] = useSearchParams();
  const duelCardRef = useRef(null);

  // Mở từ thông báo "Nhận thách đấu" (#thach-dau-cho-em): cuộn tới danh sách thách đấu đang chờ khi dữ liệu đã tải.
  useEffect(() => {
    if (ov && window.location.hash === "#thach-dau-cho-em") {
      setTimeout(() => document.getElementById("thach-dau-cho-em")?.scrollIntoView({ behavior: "smooth", block: "start" }), 200);
    }
  }, [ov]);

  // Mở từ thông báo "Phục thù" / "Thách đấu lại" (?thach=<id bạn>): chọn sẵn bạn đó trong ô thách đấu.
  useEffect(() => {
    const id = searchParams.get("thach");
    if (!id) return;
    setTarget(id);
    setDuelOpen(true);
    if (!friends) arenaService.classmates().then((r) => setFriends(r.data)).catch(() => setFriends([]));
    setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // --- trạng thái đang chơi ---
  const [run, setRun] = useState(null);
  useLockScroll(phase === "play" && !!run);
  const [idx, setIdx] = useState(0);
  // Đổi màn (sảnh → tìm đối thủ → chơi → kết quả) hoặc sang câu mới: luôn đưa về đầu trang.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [phase, idx]);
  const [picked, setPicked] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [hidden, setHidden] = useState([]);
  const [lifeUsed, setLifeUsed] = useState(false);
  const [marks, setMarks] = useState([]);
  const [combo, setCombo] = useState(0);
  const [score, setScore] = useState(0);
  const [remaining, setRemaining] = useState(20);
  const [result, setResult] = useState(null);
  // --- đấu trực tiếp (realtime) ---
  const [live, setLive] = useState(null); // { challengeId, opponentName }
  const [oppProg, setOppProg] = useState(null);
  const [liveFinal, setLiveFinal] = useState(null);
  const [pending, setPending] = useState(null); // bộ câu hỏi đã nhận, chờ ghép cặp xong mới chơi
  const [countdown, setCountdown] = useState(null);
  const qStart = useRef(0);
  const locked = useRef(false);

  useEffect(() => {
    subjectService.list().then((r) => {
      setSubjects(r.data);
      setSubjectId(r.data[0]?._id || "");
    });
  }, []);

  const loadOverview = useCallback(() => {
    if (!subjectId) return;
    arenaService
      .overview(subjectId)
      .then((r) => setOv(r.data))
      .catch((e) => setError(e.apiMessage || "Không tải được Đấu trường"));
  }, [subjectId]);

  useEffect(() => {
    setOv(null);
    loadOverview();
  }, [loadOverview]);

  const secondsPerQuestion = run?.secondsPerQuestion || 20;

  // Câu "nghe rồi chọn": tự đọc khi sang câu mới (có nút nghe lại); rời màn chơi thì tắt tiếng.
  useEffect(() => {
    if (phase !== "play" || !run) return undefined;
    const q = run.questions[idx];
    if (q?.type === "listen_choice") speakQuestionText(q.audioText || q.text);
    return () => stopSpeaking();
  }, [phase, run, idx]);

  // ---- vào trận ----
  function beginRun(data) {
    setRun(data);
    setIdx(0);
    setPicked(null);
    setFeedback(null);
    setHidden([]);
    setLifeUsed(false);
    setMarks([]);
    setCombo(0);
    setScore(0);
    setResult(null);
    setRemaining(data.secondsPerQuestion);
    locked.current = false;
    qStart.current = Date.now();
    setLive(data.live ? { challengeId: data.challengeId, opponentName: data.opponentName || null } : null);
    setOppProg(null);
    setLiveFinal(null);
    setPending(null);
    setCountdown(null);
    setPhase("play");
  }

  async function startLive() {
    setError("");
    setBusy(true);
    try {
      const data = (await arenaService.liveQueue(subjectId)).data;
      setPending(data);
      setLive({ challengeId: data.challengeId, opponentName: data.opponentName || null });
      setCountdown(data.matched ? 3 : null);
      setPhase("matching");
    } catch (e) {
      setError(e.apiMessage || "Chưa tìm được đối thủ lúc này");
    } finally {
      setBusy(false);
    }
  }

  async function cancelLive() {
    if (live?.challengeId) arenaService.liveCancel(live.challengeId).catch(() => {});
    setPending(null);
    setLive(null);
    setPhase("lobby");
  }

  // Chờ ghép cặp: hỏi máy chủ mỗi 1,5 giây; có đối thủ thì đếm ngược 3-2-1 rồi cùng vào trận.
  useEffect(() => {
    if (phase !== "matching" || !pending || countdown !== null) return undefined;
    const t = setInterval(async () => {
      try {
        const st = (await arenaService.liveStatus(pending.challengeId)).data;
        if (st.state === "expired") {
          setError("Chưa có bạn nào cùng tìm trận. Thử lại sau nhé!");
          setPending(null);
          setPhase("lobby");
        } else if (st.state !== "waiting") {
          setLive((l) => ({ ...l, opponentName: st.opponentName }));
          setCountdown(3);
        }
      } catch {
        // mạng chập chờn: thử lại ở lần sau
      }
    }, 1500);
    return () => clearInterval(t);
  }, [phase, pending, countdown]);

  useEffect(() => {
    if (phase !== "matching" || countdown === null) return undefined;
    const t = setTimeout(() => {
      if (countdown <= 1) beginRun(pending);
      else setCountdown(countdown - 1);
    }, 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, countdown, pending]);

  // Đang chơi trận trực tiếp: cập nhật tiến độ của đối thủ.
  useEffect(() => {
    if (phase !== "play" || !live?.challengeId) return undefined;
    const t = setInterval(() => {
      arenaService.liveStatus(live.challengeId).then((r) => setOppProg(r.data)).catch(() => {});
    }, 1500);
    return () => clearInterval(t);
  }, [phase, live?.challengeId]);

  // Đã xong mà bạn kia chưa xong: chờ kết quả cuối.
  useEffect(() => {
    if (phase !== "result" || !result?.duel?.live || result.duel.result || liveFinal) return undefined;
    const t = setInterval(() => {
      arenaService
        .liveStatus(result.duel.challengeId)
        .then((r) => {
          if (r.data.state === "done" && r.data.result) {
            setLiveFinal(r.data.result);
            refreshUser?.().catch?.(() => {});
          }
        })
        .catch(() => {});
    }, 2000);
    return () => clearInterval(t);
  }, [phase, result, liveFinal, refreshUser]);

  async function startSolo() {
    setError("");
    setBusy(true);
    try {
      setOppLabel("");
      beginRun((await arenaService.startRun({ subject: subjectId })).data);
    } catch (e) {
      setError(e.apiMessage || "Chưa thể bắt đầu lúc này");
    } finally {
      setBusy(false);
    }
  }

  async function openDuelPicker() {
    setDuelOpen(true);
    if (!friends) arenaService.classmates().then((r) => setFriends(r.data)).catch(() => setFriends([]));
  }

  async function startChallenge() {
    setError("");
    setBusy(true);
    try {
      setOppLabel("");
      beginRun((await arenaService.createChallenge({ subject: subjectId, opponent: target || undefined })).data);
    } catch (e) {
      setError(e.apiMessage || "Chưa gửi được thách đấu");
    } finally {
      setBusy(false);
    }
  }

  async function acceptChallenge(c) {
    setError("");
    setBusy(true);
    try {
      const data = (await arenaService.startRun({ challengeId: c._id })).data;
      setOppLabel(c.creator.name);
      beginRun(data);
    } catch (e) {
      setError(e.apiMessage || "Không nhận được thách đấu này");
      loadOverview();
    } finally {
      setBusy(false);
    }
  }

  // ---- trả lời một câu ----
  const submitAnswer = useCallback(
    async (selectedIndex) => {
      if (locked.current || !run) return;
      locked.current = true;
      const q = run.questions[idx];
      const ms = Math.min(Date.now() - qStart.current, (run.secondsPerQuestion + 2) * 1000);
      setPicked(selectedIndex);
      try {
        const res = (await arenaService.answer(run.runId, { question: q._id, selectedIndex, ms })).data;
        setFeedback(res);
        setCombo(res.combo);
        setScore(res.score);
        setMarks((m) => [...m, res.correct]);
        (res.correct ? playCorrectSound : playWrongSound)();
      } catch {
        setFeedback({ correct: false, correctIndex: -1, explanation: "", combo: 0, score });
        setMarks((m) => [...m, false]);
      }
    },
    [run, idx, score]
  );

  // ---- đồng hồ đếm ngược từng câu ----
  useEffect(() => {
    if (phase !== "play" || feedback) return undefined;
    const t = setInterval(() => {
      const left = run.secondsPerQuestion - (Date.now() - qStart.current) / 1000;
      setRemaining(Math.max(0, left));
      if (left <= 0) submitAnswer(-1);
    }, 100);
    return () => clearInterval(t);
  }, [phase, feedback, run, submitAnswer]);

  // ---- sang câu kế / kết thúc sau khi xem đáp án ----
  const advance = useCallback(async () => {
    if (!run) return;
    if (idx + 1 < run.questions.length) {
      setIdx(idx + 1);
      setPicked(null);
      setFeedback(null);
      setHidden([]);
      setRemaining(run.secondsPerQuestion);
      locked.current = false;
      qStart.current = Date.now();
      return;
    }
    setBusy(true);
    try {
      const res = (await arenaService.finish(run.runId)).data;
      setResult(res);
      setPhase("result");
      refreshUser?.().catch?.(() => {});
      loadOverview();
    } catch (e) {
      setError(e.apiMessage || "Không nộp được bài thi");
      setPhase("lobby");
    } finally {
      setBusy(false);
    }
  }, [run, idx, refreshUser, loadOverview]);

  // ---- thoát giữa trận: nộp luôn lượt thi (câu chưa làm tính sai) để kết quả và trận đấu không bị treo ----
  async function quitRun() {
    const msg = live
      ? "Thoát trận đấu trực tiếp? Các câu chưa làm tính là sai, nếu đối thủ chơi xong em sẽ bị tính thua."
      : run?.challengeId
      ? "Thoát trận thách đấu? Các câu chưa làm tính là sai và kết quả được tính luôn."
      : "Thoát lượt thi? Các câu chưa làm tính là sai, lượt thi được nộp với số câu đã làm.";
    if (!(await dialog.confirm({ message: msg, confirmText: "Thoát", cancelText: "Chơi tiếp", danger: true }))) return;
    locked.current = true;
    stopSpeaking();
    setBusy(true);
    try {
      const res = (await arenaService.finish(run.runId)).data;
      setResult(res);
      setPhase("result");
      refreshUser?.().catch?.(() => {});
    } catch {
      setPhase("lobby");
    } finally {
      setBusy(false);
      loadOverview();
    }
  }

  useEffect(() => {
    if (!feedback) return undefined;
    const t = setTimeout(advance, NEXT_DELAY + (feedback.explanation && !feedback.correct ? 1200 : 0));
    return () => clearTimeout(t);
  }, [feedback, advance]);

  async function declineChallenge(c) {
    const ask = c.direct ? `Từ chối lời thách đấu của ${c.creator.name}? Bạn ấy sẽ nhận được thông báo.` : `Bỏ qua lời thách cả lớp của ${c.creator.name}?`;
    if (!(await dialog.confirm({ message: ask, confirmText: c.direct ? "Từ chối" : "Bỏ qua" }))) return;
    setError("");
    try {
      await arenaService.declineChallenge(c._id);
    } catch (e) {
      setError(e.apiMessage || "Chưa thực hiện được, em thử lại nhé");
    }
    loadOverview();
  }

  async function cancelChallenge(c) {
    if (!(await dialog.confirm({ message: `Huỷ lời thách đấu gửi ${c.direct ? c.vs : "cả lớp"}?`, confirmText: "Huỷ lời mời" }))) return;
    setError("");
    try {
      await arenaService.cancelChallenge(c._id);
    } catch (e) {
      setError(e.apiMessage || "Chưa huỷ được lời mời");
    }
    loadOverview();
  }

  async function useFifty() {
    if (lifeUsed || feedback || !run) return;
    try {
      const res = (await arenaService.fifty(run.runId, run.questions[idx]._id)).data;
      setHidden(res.hide);
      setLifeUsed(true);
    } catch (e) {
      setError(e.apiMessage || "Không dùng được quyền trợ giúp");
    }
  }

  const subjectName = useMemo(() => subjects.find((s) => s._id === subjectId)?.name, [subjects, subjectId]);

  if (!user?.grade) return <Navigate to="/chon-lop" replace />;

  // ====================== MÀN GHÉP CẶP ======================
  if (phase === "matching") {
    return (
      <div className="page">
        <div className="mx-auto max-w-xl rounded-[2rem] bg-white p-8 text-center shadow-elevation-2">
          <OwlMascot className="mx-auto h-24 w-24" />
          {countdown === null ? (
            <>
              <p className="mt-3 font-display text-2xl font-black text-slate-800">Đang tìm đối thủ…</p>
              <p className="mt-1 font-semibold text-slate-500">Chờ một bạn cùng lớp, cùng môn {subjectName}. Tối đa 2 phút.</p>
              <div className="mt-4 flex justify-center"><Spinner /></div>
              <button type="button" onClick={cancelLive} className="mt-5 rounded-full border-2 border-slate-200 px-6 py-2.5 font-display font-black text-slate-600 hover:border-red-300 hover:text-red-500">
                Huỷ tìm trận
              </button>
            </>
          ) : (
            <>
              <p className="mt-3 font-display text-2xl font-black text-violet-700">Đã tìm thấy đối thủ!</p>
              <p className="font-semibold text-slate-600">{live?.opponentName || "Một bạn cùng lớp"}</p>
              <p className="mt-4 font-display text-8xl font-black text-primary">{countdown}</p>
            </>
          )}
        </div>
      </div>
    );
  }

  // ====================== MÀN CHƠI ======================
  if (phase === "play" && run) {
    const q = run.questions[idx];
    const isFifty = q.choices.length >= 3;
    const choiceImgs = hasChoiceImages(q);
    // Màn thi chiếm trọn màn hình (che thanh menu), vừa khít một màn — không phải cuộn trong lúc tính giờ.
    return (
      <div className="fixed inset-0 z-40 flex flex-col bg-gradient-to-b from-sky-50 to-violet-50">
        <div className="mx-auto flex min-h-0 w-full max-w-[92rem] flex-1 flex-col p-3 sm:p-4 lg:px-8">
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-[2rem] bg-white p-4 shadow-elevation-2 sm:p-6">
            {/* HUD */}
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={quitRun}
                disabled={busy}
                title="Thoát trận"
                aria-label="Thoát trận"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 hover:text-slate-700 disabled:opacity-50"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <TimerRing remaining={feedback ? Math.max(remaining, 0) : remaining} total={secondsPerQuestion} />
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg font-black text-slate-800">
                  Câu {idx + 1}/{run.total} <span className="ml-1 text-sm font-bold text-slate-400">· {subjectName}</span>
                </p>
                <div className="mt-2 flex gap-1.5">
                  {run.questions.map((_, i) => (
                    <span
                      key={i}
                      className={cn(
                        "h-2.5 flex-1 rounded-full transition-all",
                        marks[i] === true ? "bg-emerald-500" : marks[i] === false ? "bg-rose-400" : i === idx ? "bg-primary/40" : "bg-slate-200"
                      )}
                    />
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className={cn("flex items-center gap-1 rounded-full px-3 py-1.5 font-display text-lg font-black transition", combo >= 3 ? "bg-orange-100 text-orange-600" : "bg-slate-100 text-slate-500")}>
                  <Flame className="h-6 w-6" /> x{combo}
                </span>
                <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1.5 font-display text-lg font-black text-emerald-700">
                  <Target className="h-6 w-6" /> {score}
                </span>
                <button
                  type="button"
                  onClick={useFifty}
                  disabled={lifeUsed || !!feedback || !isFifty}
                  title="Bỏ bớt 2 đáp án sai (1 lần mỗi trận)"
                  className="rounded-full bg-violet-100 px-3 py-1.5 font-display text-lg font-black text-violet-700 transition hover:bg-violet-200 disabled:opacity-40"
                >
                  50:50
                </button>
              </div>
            </div>

            {live && (
              <div className="mt-4 flex items-center gap-3 rounded-2xl bg-violet-50 px-4 py-2.5 ring-1 ring-violet-100">
                <Swords className="h-6 w-6 shrink-0 text-violet-600" />
                <p className="min-w-0 flex-1 truncate text-sm font-bold text-violet-800">
                  {live.opponentName || oppProg?.opponentName || "Đối thủ"}: {oppProg?.opp ? `đã làm ${oppProg.opp.answered}/${run.total} câu` : "đang chơi…"}
                  {oppProg?.opp?.done && " · đã xong"}
                </p>
                <div className="h-2.5 w-32 overflow-clip rounded-full bg-violet-200">
                  <div className="h-full rounded-full bg-violet-500 transition-all duration-500" style={{ width: `${((oppProg?.opp?.answered || 0) / run.total) * 100}%` }} />
                </div>
              </div>
            )}

            {/* Câu hỏi */}
            <QuestionStage
              className="mt-4"
              imageUrl={q.imageUrl}
              hasChoiceImages={choiceImgs}
              prompt={
                <>
                  <p className="whitespace-pre-line text-2xl font-bold leading-snug text-slate-800 sm:text-3xl">{q.text}</p>
                  {q.type === "listen_choice" && (
                    <button type="button" onClick={() => speakQuestionText(q.audioText || q.text)} className="mt-3 flex items-center gap-2 rounded-full bg-sky-100 px-5 py-2 font-display text-lg font-black text-sky-700 transition hover:bg-sky-200 active:scale-95">
                      <Img3D name="speaker" className="h-5 w-5 text-sky-700" /> Nghe lại
                    </button>
                  )}
                </>
              }
              choices={
                <div className={choiceGridClass(choiceImgs, q.choices.length)}>
              {q.choices.map((c, i) => {
                if (hidden.includes(i)) return <div key={i} className="min-h-[4.5rem] rounded-2xl bg-slate-50 ring-2 ring-dashed ring-slate-200" />;
                const showRight = feedback && i === feedback.correctIndex;
                const showWrong = feedback && picked === i && !feedback.correct;
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={!!feedback}
                    onClick={() => submitAnswer(i)}
                    className={cn(
                      "relative flex min-h-[4.5rem] flex-col items-center justify-center gap-1 rounded-2xl px-12 py-3 text-center text-xl font-bold ring-2 transition sm:text-2xl",
                      choiceImgs && "h-full min-h-0 px-3 pb-2 pt-10",
                      showRight && "bg-emerald-50 text-emerald-700 ring-emerald-400",
                      showWrong && "bg-rose-50 text-rose-600 ring-rose-400",
                      !feedback && "bg-white text-slate-700 shadow-[0_4px_0_0_#e2e8f0] ring-slate-200 hover:-translate-y-0.5 hover:ring-sky-300 active:translate-y-0.5",
                      feedback && !showRight && !showWrong && "bg-white text-slate-400 ring-slate-100"
                    )}
                  >
                    <span className={cn("absolute left-3 flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-sm font-black text-slate-500", choiceImgs ? "top-2" : "top-1/2 -translate-y-1/2")}>{LETTERS[i]}</span>
                    {q.choiceImages?.[i] && <ChoiceImage src={q.choiceImages[i]} />}
                    {c}
                    {showRight && <Img3D name="check" weight="fill" className="absolute right-4 top-1/2 h-7 w-7 -translate-y-1/2 text-green-500" />}
                    {showWrong && <Img3D name="cross" weight="fill" className="absolute right-4 top-1/2 h-7 w-7 -translate-y-1/2 text-rose-500" />}
                  </button>
                );
              })}
                </div>
              }
            />

            {/* Phản hồi tức thì — chỗ cố định để màn không nhảy */}
            <div className="mt-3 min-h-[3.5rem] shrink-0">
              {feedback && (
                <div className={cn("flex items-center gap-3 rounded-2xl px-4 py-3", feedback.correct ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700")}>
                  <OwlMascot className="h-10 w-10 shrink-0" animated={false} covering={!feedback.correct} />
                  <div className="min-w-0">
                    <p className="font-display text-lg font-black">
                      {picked === -1 ? "Hết giờ rồi!" : feedback.correct ? (feedback.combo >= 3 ? `Đúng rồi! Combo x${feedback.combo}` : "Chính xác!") : "Chưa đúng rồi 😅"}
                    </p>
                    {!feedback.correct && feedback.explanation && <p className="text-sm font-semibold">Giải thích: {feedback.explanation}</p>}
                  </div>
                </div>
              )}
              {error && <p className="mt-2 text-sm font-semibold text-red-600">{error}</p>}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ====================== MÀN KẾT QUẢ ======================
  if (phase === "result" && result) {
    const rawDuel = result.duel;
    const duel = liveFinal
      ? { ...rawDuel, role: "opponent", result: liveFinal.result, theirScore: liveFinal.theirScore }
      : rawDuel?.live && rawDuel.result
      ? { ...rawDuel, role: "opponent" }
      : rawDuel;
    const oppName = live?.opponentName || oppLabel || "đối thủ";
    const scoreLine = duel?.theirScore !== undefined ? `Em ${result.score} – ${duel.theirScore} ${oppName}` : "";
    const sameScore = duel?.theirScore === result.score;
    const banner =
      rawDuel?.live && !duel.result
        ? { text: "Em đã về đích", cls: "from-violet-500 to-indigo-600", sub: `Đang chờ ${oppName} làm xong để chốt kết quả.` }
        : duel?.role === "opponent"
        ? duel.result === "win"
          ? { text: `Em thắng ${oppName}!`, cls: "from-amber-400 to-orange-500", sub: `${scoreLine} câu đúng${sameScore ? " · em nhanh hơn" : ""}` }
          : duel.result === "draw"
          ? { text: "Hoà nhau", cls: "from-sky-400 to-indigo-500", sub: `${scoreLine} câu đúng · cùng thời gian` }
          : { text: `${oppName.charAt(0).toUpperCase()}${oppName.slice(1)} thắng trận này`, cls: "from-slate-500 to-slate-700", sub: `${scoreLine} câu đúng${sameScore ? " · bạn ấy nhanh hơn" : ""}. Luyện thêm rồi thách đấu lại nhé.` }
        : duel?.role === "creator"
        ? {
            text: "Đã gửi thách đấu",
            cls: "from-violet-500 to-indigo-600",
            sub: `${duel.direct ? "Bạn ấy" : "Các bạn trong lớp"} có ${duel.hours || 24} giờ để nhận lời. Có kết quả, bị từ chối hay hết hạn em đều được báo.`,
          }
        : { text: result.score >= 9 ? "Xuất sắc!" : result.score >= 6 ? "Giỏi lắm!" : "Cố lên nào!", cls: "from-primary to-emerald-500", sub: `${subjectName} · ${result.total} câu` };
    return (
      <div>
        <div className="page">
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
                  <li className="flex items-center gap-2"><Swords className="h-5 w-5 text-violet-500" /> Thách đấu bạn: thắng được thêm +30 điểm</li>
                </ul>
              </section>
            </aside>
          </div>
        </div>
      </div>
    );
  }

  // ====================== SẢNH ======================
  const tier = ov?.tier;
  return (
    <div>
      <div className="page">
        {/* Hero: hạng + tiến độ */}
        <section className="relative overflow-clip rounded-[2.25rem] bg-gradient-to-br from-violet-600 via-indigo-600 to-sky-500 p-6 text-white shadow-elevation-2 sm:p-8">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-fuchsia-400/20 blur-3xl" />
          <div className="relative flex flex-wrap items-center gap-6">
            <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-[2rem] bg-white/15 shadow-inner ring-2 ring-white/30">{tier ? <TierIcon tier={tier} className="h-16 w-16" /> : <Swords className="h-14 w-14 text-white" />}</div>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-white/70"><Swords className="h-5 w-5" /> Đấu trường {user.grade.name}</p>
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

        {ov?.lastWeek?.mine?.length > 0 && (
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-amber-50 px-5 py-3 ring-2 ring-amber-200">
            <Img3D name="trophy" className="h-9 w-9" />
            <p className="font-bold text-amber-800">
              Giải đấu tuần {ov.lastWeek.label}: em đạt{" "}
              {ov.lastWeek.mine.map((w) => `hạng ${w.rank} (+${w.reward} điểm)`).join(", ")} — phần thưởng đã vào ví!
            </p>
          </div>
        )}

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
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-4">
          <div className="flex flex-col rounded-[1.75rem] bg-gradient-to-br from-rose-50 to-pink-50 p-6 shadow-elevation-1 ring-1 ring-rose-100">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-200"><Img3D name="users" className="h-8 w-8 text-rose-600" /></span>
            <h2 className="mt-3 font-display text-2xl font-black text-slate-800">Đấu trực tiếp</h2>
            <p className="mt-1 flex-1 text-slate-500">Ghép cặp với một bạn cùng lớp đang online. Hai bạn chơi cùng bộ câu hỏi, cùng lúc và thấy tiến độ của nhau thời gian thực.</p>
            <button type="button" onClick={startLive} disabled={busy || !subjectId} className="mt-4 rounded-full bg-rose-500 px-6 py-3 font-display text-lg font-black text-white shadow-[0_4px_0_0_#be123c] transition hover:-translate-y-0.5 disabled:opacity-60">
              {busy ? "Đang vào..." : "Tìm đối thủ"}
            </button>
          </div>
          <div className="flex flex-col rounded-[1.75rem] bg-white p-6 shadow-elevation-1">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100"><Img3D name="clock" className="h-8 w-8 text-emerald-600" /></span>
            <h2 className="mt-3 font-display text-2xl font-black text-slate-800">Luyện nhanh</h2>
            <p className="mt-1 flex-1 text-slate-500">{ov?.config.questions || 10} câu ngẫu nhiên, mỗi câu {ov?.config.secondsPerQuestion || 20} giây. Trả lời liên tiếp đúng để có combo và điểm thưởng.</p>
            <button type="button" onClick={startSolo} disabled={busy || !subjectId} className="mt-4 rounded-full bg-primary px-6 py-3 font-display text-lg font-black text-white shadow-[0_4px_0_0_#049245] transition hover:-translate-y-0.5 disabled:opacity-60">
              {busy ? "Đang chuẩn bị..." : "Chơi ngay"}
            </button>
          </div>

          <div ref={duelCardRef} className="flex flex-col rounded-[1.75rem] bg-white p-6 shadow-elevation-1">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-100"><Swords className="h-8 w-8 text-violet-600" /></span>
            <h2 className="mt-3 font-display text-2xl font-black text-slate-800">Thách đấu bạn</h2>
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

          <div className="flex flex-col rounded-[1.75rem] bg-gradient-to-br from-amber-50 to-orange-50 p-6 shadow-elevation-1 ring-1 ring-amber-100">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-200"><Img3D name="trophy" className="h-8 w-8 text-amber-600" /></span>
            <h2 className="mt-3 font-display text-2xl font-black text-slate-800">Giải đấu tuần</h2>
            {ov && !ov.config.weeklyEnabled ? (
              <p className="mt-1 flex-1 text-slate-600">Tuần này giải đấu tạm dừng, không trao thưởng. Em vẫn thi đấu và lên hạng bình thường.</p>
            ) : (
              <>
                <p className="mt-1 flex-1 text-slate-600">
                  Tuần {ov?.weekly.label || ""} (Thứ Hai 0:00 – Chủ nhật 23:59). Lượt tốt nhất của em trong tuần được tính. Top 3 mỗi môn nhận{" "}
                  <b>{(ov?.config.weeklyRewards || [200, 120, 60]).join(" / ")}</b> điểm thưởng, trao tự động lúc 0 giờ thứ Hai.
                  {ov?.config.weeklyMinRuns > 1 && ` Cần thi ít nhất ${ov.config.weeklyMinRuns} lượt trong tuần.`}
                </p>
                {ov && (
                  <p className="mt-3 rounded-xl bg-white/80 px-3 py-2 font-bold text-amber-800">
                    Còn {countdownText(ov.weekly.endsAt)} ·{" "}
                    {ov.weekly.me ? `em đang hạng ${ov.weekly.me.rank}` : "em chưa có thành tích tuần này"}
                  </p>
                )}
              </>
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
            <div className="mt-3 grid gap-2 lg:grid-cols-2">
              {ov.notifications.map((n) => (
                <NoticeItem key={n._id} n={n} onOpen={(item) => !item.read && notificationService.markRead(item._id).then(loadOverview).catch(() => {})} />
              ))}
            </div>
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
                        <span className="block truncate font-bold text-slate-700">
                          {c.live ? `Đấu trực tiếp với ${c.vs}` : c.iAmCreator ? `Em thách ${c.direct ? c.vs : "cả lớp"}` : `${c.vs} thách em`}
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
    </div>
  );
}
