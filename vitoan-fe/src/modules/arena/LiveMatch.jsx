// Màn đấu trực tuyến THỜI GIAN THỰC: hai bạn cùng thấy một câu, ai bấm đúng trước được điểm
// và cả hai cùng sang câu kế. Mọi diễn biến do máy chủ quyết định (WebSocket / socket.io).
import { useCallback, useEffect, useRef, useState } from "react";
import { useBlocker } from "react-router-dom";
import { assetUrl, withAssetBase } from "../../lib/assetUrl.js";
import { openArenaSocket } from "./arenaSocket.js";
import { useDialog } from "../../context/DialogContext.jsx";
import { ChoiceImage } from "../practice/QuestionImage.jsx";
import QuestionStage, { choiceGridClass, hasChoiceImages } from "../practice/QuestionStage.jsx";
import OwlMascot from "../../components/illustrations/OwlMascot.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import { Swords, ChevronLeft } from "../../components/ui/icons.jsx";
import { Img3D } from "../../lib/icons3d.jsx";
import { speakQuestionText, stopSpeaking } from "../../lib/speech.js";
import { cn } from "../../lib/utils";
import { LETTERS } from "./arenaUi.jsx";
import { TimerRing } from "./Board.jsx";

const preload = (urls = []) =>
  urls.forEach((u) => {
    new Image().src = assetUrl(u);
  });

export default function LiveMatch({ challengeId, opponentName, subjectName, onEnd, onLeave }) {
  const dialog = useDialog();
  const socketRef = useRef(null);
  // Bấm Back của trình duyệt giữa trận: hỏi lại, đồng ý thì báo rời trận (bị xử thua) rồi mới đi.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    (async () => {
      const ok = await dialog.confirm({ message: "Thoát trận đấu trực tuyến? Em sẽ bị tính thua và bạn kia thắng.", confirmText: "Thoát", cancelText: "Chơi tiếp", danger: true });
      if (!ok) return blocker.reset();
      socketRef.current?.emit("live:leave");
      blocker.proceed();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocker.state]);
  const offsetRef = useRef(0); // lệch giờ giữa máy chủ và máy này
  const leftRef = useRef(0);
  const [status, setStatus] = useState("connecting"); // connecting | lobby | starting | question | reveal
  const [error, setError] = useState("");
  const [names, setNames] = useState({ me: "Em", opp: opponentName || "Bạn ấy" });
  const [oppOnline, setOppOnline] = useState(true);
  const [total, setTotal] = useState(10);
  const [scores, setScores] = useState({ me: 0, opp: 0 });
  const [marks, setMarks] = useState([]); // "me" | "opp" | "none" cho từng câu đã xong
  const [startsAt, setStartsAt] = useState(null);
  const [cur, setCur] = useState(null); // { idx, question, endsAt, seconds }
  const [picked, setPicked] = useState(null);
  const [locked, setLocked] = useState(false);
  const [oppLocked, setOppLocked] = useState(false);
  const [reveal, setReveal] = useState(null);
  const [now, setNow] = useState(Date.now());

  const syncClock = (serverNow) => {
    if (serverNow) offsetRef.current = serverNow - Date.now();
  };

  const showQuestion = useCallback((d) => {
    syncClock(d.serverNow);
    setCur({ idx: d.idx, question: d.question, endsAt: d.endsAt, seconds: d.seconds });
    setTotal(d.total);
    setScores(d.scores);
    setPicked(null);
    setLocked(!!d.locked);
    setOppLocked(!!d.oppLocked);
    setReveal(null);
    setStatus("question");
  }, []);

  const showReveal = useCallback((r) => {
    setReveal(r);
    setScores(r.scores);
    setMarks((m) => {
      const next = [...m];
      next[r.idx] = r.winner;
      return next;
    });
    setStatus("reveal");
  }, []);

  useEffect(() => {
    const socket = openArenaSocket();
    socketRef.current = socket;

    socket.on("connect", () => {
      setError("");
      socket.emit("live:join", { challengeId }, (ack) => {
        if (ack && !ack.ok) setError(ack.message || "Không vào được phòng đấu");
      });
    });
    socket.on("live:state", (raw) => {
      const s = withAssetBase(raw);
      syncClock(s.serverNow);
      preload(s.images);
      setNames({ me: s.me.name || "Em", opp: s.opp.name });
      setOppOnline(s.opp.online);
      setTotal(s.total);
      setScores(s.scores);
      setMarks(s.marks || []);
      if (s.phase === "starting") {
        setStartsAt(s.startsAt);
        setStatus("starting");
      } else if (s.question) {
        showQuestion(s.question);
        if (s.reveal) showReveal(s.reveal);
      } else {
        setStatus("lobby");
      }
    });
    socket.on("live:starting", (d) => {
      syncClock(d.serverNow);
      preload(d.images);
      setStartsAt(d.startsAt);
      setStatus("starting");
    });
    socket.on("live:question", (d) => showQuestion(withAssetBase(d)));
    socket.on("live:wrong", (d) => {
      setPicked(d.selectedIndex);
      setLocked(true);
    });
    socket.on("live:oppWrong", () => setOppLocked(true));
    socket.on("live:reveal", (d) => showReveal(withAssetBase(d)));
    socket.on("live:oppStatus", (d) => setOppOnline(d.online));
    socket.on("live:end", (d) => onEnd(withAssetBase(d.result), withAssetBase(d.final)));
    socket.on("live:gone", () => {
      setError("Trận đấu này đã kết thúc");
      setTimeout(onLeave, 1500);
    });
    socket.on("live:error", (d) => setError(d.message || "Có lỗi xảy ra"));

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challengeId]);

  // Đồng hồ: cập nhật 10 lần mỗi giây để vòng đếm giờ chạy mượt.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const q = cur?.question;
    if (status === "question" && q?.type === "listen_choice") speakQuestionText(q.audioText || q.text);
    return () => stopSpeaking();
  }, [status, cur?.idx]); // eslint-disable-line react-hooks/exhaustive-deps

  function choose(i) {
    if (status !== "question" || locked || picked !== null) return;
    setPicked(i);
    socketRef.current?.emit("live:answer", { selectedIndex: i });
  }

  async function quit() {
    const ok = await dialog.confirm({
      message: "Thoát trận đấu trực tuyến? Em sẽ bị tính thua và bạn kia thắng.",
      confirmText: "Thoát",
      cancelText: "Chơi tiếp",
      danger: true,
    });
    if (!ok) return;
    socketRef.current?.emit("live:leave");
    onLeave();
  }

  const serverNow = now + offsetRef.current;
  if (cur && status === "question") leftRef.current = Math.max(0, (cur.endsAt - serverNow) / 1000);
  const remaining = leftRef.current; // hiện đáp án thì kim dừng tại chỗ, không nhảy về 0
  const startIn = startsAt ? Math.max(0, Math.ceil((startsAt - serverNow) / 1000)) : 0;

  // ---------- chưa vào trận ----------
  if (status === "connecting" || status === "lobby" || status === "starting") {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-gradient-to-b from-violet-50 to-sky-50 p-4">
        <div className="m-auto w-full max-w-xl rounded-[1.5rem] bg-white p-8 text-center shadow-elevation-2">
          <OwlMascot className="mx-auto h-24 w-24" />
          {status === "starting" ? (
            <>
              <p className="mt-3 font-display text-2xl font-black text-violet-700">Cả hai đã vào phòng!</p>
              <p className="font-semibold text-slate-600">
                {names.me} và {names.opp} cùng bắt đầu sau
              </p>
              <p className="mt-3 font-display text-8xl font-black text-primary">{startIn || "Đấu!"}</p>
            </>
          ) : (
            <>
              <p className="mt-3 font-display text-2xl font-black text-slate-800">
                {status === "connecting" ? "Đang vào phòng đấu…" : `Đang chờ ${names.opp} vào phòng…`}
              </p>
              <div className="mt-4 flex justify-center"><Spinner /></div>
              {error && <p className="mt-3 text-sm font-semibold text-red-600">{error}</p>}
              <button type="button" onClick={quit} className="mt-5 rounded-full border-2 border-slate-200 px-6 py-2.5 font-display font-black text-slate-600 hover:border-red-300 hover:text-red-500">
                Rời phòng
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  // ---------- đang đấu ----------
  const q = cur.question;
  const imgs = hasChoiceImages(q);
  const revealing = status === "reveal" && reveal;
  const banner = revealing
    ? reveal.winner === "me"
      ? { text: "Em nhanh hơn! +1 điểm", cls: "bg-emerald-50 text-emerald-800" }
      : reveal.winner === "opp"
      ? { text: `${names.opp} nhanh hơn rồi`, cls: "bg-rose-50 text-rose-700" }
      : reveal.reason === "timeout"
      ? { text: "Hết giờ, không ai được điểm", cls: "bg-slate-100 text-slate-700" }
      : { text: "Cả hai đều chưa đúng", cls: "bg-slate-100 text-slate-700" }
    : locked
    ? { text: `Em chọn sai rồi, chờ xem ${names.opp} trả lời…`, cls: "bg-rose-50 text-rose-700" }
    : oppLocked
    ? { text: `${names.opp} vừa chọn sai! Em trả lời thật nhanh nào`, cls: "bg-amber-50 text-amber-800" }
    : picked !== null
    ? { text: "Đã gửi đáp án…", cls: "bg-sky-50 text-sky-700" }
    : { text: "Ai đúng trước được điểm. Bấm nhanh nào!", cls: "bg-violet-50 text-violet-700" };

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-gradient-to-b from-sky-50 to-violet-50">
      <div className="mx-auto flex min-h-0 w-full max-w-[92rem] flex-1 flex-col p-3 sm:p-4 lg:px-8">
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-[1.5rem] bg-white p-4 shadow-elevation-2 sm:p-6">
          <div className="-order-2 flex flex-wrap items-center gap-4">
            <button type="button" onClick={quit} title="Thoát trận" aria-label="Thoát trận" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 hover:text-slate-700">
              <ChevronLeft className="h-6 w-6" />
            </button>
            <TimerRing remaining={remaining} total={cur.seconds || 20} />
            <div className="min-w-0 flex-1">
              <p className="font-display text-lg font-black text-slate-800">
                Câu {cur.idx + 1}/{total} <span className="ml-1 text-sm font-bold text-slate-400">· {subjectName}</span>
              </p>
              <div className="mt-2 flex gap-1.5">
                {Array.from({ length: total }, (_, i) => (
                  <span key={i} className={cn("h-2.5 flex-1 rounded-full transition-colors", marks[i] === "me" ? "bg-emerald-500" : marks[i] === "opp" ? "bg-rose-400" : marks[i] === "none" ? "bg-slate-300" : i === cur.idx ? "bg-primary/40" : "bg-slate-200")} />
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2 font-display text-lg font-black">
              <span className="rounded-full bg-emerald-100 px-3 py-1.5 text-emerald-700">{names.me.split(" ").pop()} {scores.me}</span>
              <Swords className="h-6 w-6 text-violet-500" />
              <span className="rounded-full bg-rose-100 px-3 py-1.5 text-rose-700">{scores.opp} {names.opp.split(" ").pop()}</span>
            </div>
          </div>

          {!oppOnline && (
            <p className="mt-3 rounded-2xl bg-amber-50 px-4 py-2 text-sm font-bold text-amber-800 ring-1 ring-amber-200">
              {names.opp} đang mất kết nối. Nếu không nối lại trong 20 giây, em sẽ thắng.
            </p>
          )}
          {error && <p className="mt-3 text-sm font-semibold text-red-600">{error}</p>}

          <QuestionStage
            className="mt-4"
            compact
            imageUrl={q.imageUrl}
            hasChoiceImages={imgs}
            prompt={
              <>
                <p className="whitespace-pre-line text-2xl font-bold leading-snug text-slate-800 sm:text-3xl">{q.text}</p>
                {q.type === "listen_choice" && (
                  <button type="button" onClick={() => speakQuestionText(q.audioText || q.text)} className="mt-3 flex items-center gap-2 rounded-full bg-sky-100 px-5 py-2 font-display text-lg font-black text-sky-700 transition hover:bg-sky-200 active:scale-[0.96]">
                    <Img3D name="speaker" className="h-5 w-5 text-sky-700" /> Nghe lại
                  </button>
                )}
              </>
            }
            choices={
              <div className={choiceGridClass(imgs, q.choices.length)}>
                {q.choices.map((c, i) => {
                  const isRight = revealing && i === reveal.correctIndex;
                  const mineWrong = (revealing ? reveal.myPick === i : picked === i && locked) && !isRight;
                  const oppPickedThis = revealing && reveal.oppPick === i;
                  const disabled = status !== "question" || locked || picked !== null;
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={disabled}
                      onClick={() => choose(i)}
                      className={cn(
                        "relative flex min-h-[3.25rem] flex-col sm:min-h-[4.5rem] items-center justify-center gap-1 rounded-2xl px-12 py-2 text-center text-xl sm:py-3 font-bold ring-2 transition sm:text-2xl",
                        imgs && "h-full min-h-0 px-2 pb-1 pt-8 text-base leading-tight sm:px-3 sm:pb-2 sm:pt-10 sm:text-2xl",
                        isRight && "bg-emerald-50 text-emerald-700 ring-emerald-400",
                        mineWrong && "bg-rose-50 text-rose-600 ring-rose-400",
                        !isRight && !mineWrong && !disabled && "bg-white text-slate-700 shadow-[0_4px_0_0_#e2e8f0] ring-slate-200 hover:-translate-y-0.5 hover:ring-sky-300 active:translate-y-0.5",
                        !isRight && !mineWrong && disabled && picked === i && !revealing && "bg-sky-50 text-sky-700 ring-sky-300",
                        !isRight && !mineWrong && disabled && picked !== i && "bg-white text-slate-400 ring-slate-100",
                      )}
                    >
                      <span className={cn("absolute left-3 flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-sm font-extrabold text-slate-500", imgs ? "top-2" : "top-1/2 -translate-y-1/2")}>{LETTERS[i]}</span>
                      {q.choiceImages?.[i] && <ChoiceImage src={q.choiceImages[i]} />}
                      {c}
                      {oppPickedThis && <span className="absolute right-3 top-2 rounded-full bg-violet-100 px-2 py-0.5 text-xs font-extrabold text-violet-700">{names.opp.split(" ").pop()}</span>}
                      {isRight && <Img3D name="check" weight="fill" className="absolute right-4 top-1/2 h-7 w-7 -translate-y-1/2 text-green-500" />}
                      {mineWrong && <Img3D name="cross" weight="fill" className="absolute right-4 top-1/2 h-7 w-7 -translate-y-1/2 text-rose-500" />}
                    </button>
                  );
                })}
              </div>
            }
          />

          <div className="-order-1 mt-2 h-14 shrink-0 sm:order-none sm:mt-3 sm:h-auto sm:min-h-[3.5rem]">
            <div className={cn("flex h-full items-center gap-3 overflow-hidden rounded-2xl px-3 py-1 sm:px-4 sm:py-3", banner.cls)}>
              <OwlMascot className="hidden h-10 w-10 shrink-0 sm:block" animated={false} covering={revealing ? reveal.winner !== "me" : locked} />
              <div className="min-w-0">
                <p className="font-display text-sm font-black leading-tight sm:text-lg">{banner.text}</p>
                {revealing && reveal.winner !== "me" && reveal.explanation && <p className="line-clamp-2 text-xs font-semibold leading-tight sm:line-clamp-none sm:text-sm">Giải thích: {reveal.explanation}</p>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
