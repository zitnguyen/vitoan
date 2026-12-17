import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useLockScroll from "../../lib/useLockScroll.js";
import { hasChoiceImages } from "../practice/QuestionStage.jsx";
import { useDialog } from "../../context/DialogContext.jsx";
import { Navigate, useBlocker, useSearchParams } from "react-router-dom";
import { arenaService, subjectService } from "../../api/services";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { openArenaSocket } from "./arenaSocket.js";
import { reloadIfOutdated } from "../../lib/appUpdate.js";
import Spinner from "../../components/ui/Spinner.jsx";
import OwlMascot from "../../components/illustrations/OwlMascot.jsx";
import { playCorrectSound, playWrongSound } from "../../lib/sound.js";
import { speakQuestionText, stopSpeaking } from "../../lib/speech.js";
import { NEXT_DELAY } from "./arenaUi.jsx";
import ArenaLobby from "./ArenaLobby.jsx";
import MatchResult from "./MatchResult.jsx";
import MatchScreen from "./MatchScreen.jsx";
import LiveMatch from "./LiveMatch.jsx";

export default function ArenaPage() {
  const { user, refreshUser } = useAuth();
  const dialog = useDialog();
  const [subjects, setSubjects] = useState([]);
  const [subjectId, setSubjectId] = useState("");
  const [ov, setOv] = useState(null);
  const [phase, setPhase] = useState("lobby"); // lobby | play | result
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false); // "solo" | "live" | true: nút nào đang chạy
  const [friends, setFriends] = useState(null);

  const [duelOpen, setDuelOpen] = useState(false);
  const [target, setTarget] = useState("");
  const [oppLabel, setOppLabel] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const duelCardRef = useRef(null);

  useEffect(() => {
    if (ov && window.location.hash === "#thach-dau-cho-em") {
      setTimeout(() => document.getElementById("thach-dau-cho-em")?.scrollIntoView({ behavior: "smooth", block: "start" }), 200);
    }
  }, [ov]);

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

  // Đang làm trận mà bấm Back của trình duyệt hay đổi trang: hỏi lại, đồng ý thì nộp trận (câu chưa làm tính sai) rồi mới đi.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => phase === "play" && !!run && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    (async () => {
      const ok = await dialog.confirm({
        message: run?.challengeId ? "Thoát trận thách đấu? Các câu chưa làm tính là sai và nộp bài luôn." : "Thoát giữa chừng? Các câu chưa làm tính là sai.",
        confirmText: "Thoát",
        cancelText: "Chơi tiếp",
        danger: true,
      });
      if (!ok) return blocker.reset();
      try {
        await arenaService.finish(run.runId);
      } catch {
        /* trận đã đóng hoặc mất mạng: vẫn cho em đi */
      }
      blocker.proceed();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocker.state]);
  useLockScroll((phase === "play" && !!run) || phase === "matching" || phase === "live");
  const [idx, setIdx] = useState(0);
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
  const [allNotes, setAllNotes] = useState(false);
  // --- đấu trực tuyến (realtime) ---
  const [live, setLive] = useState(null); // { challengeId, opponentName }
  const [liveFinal, setLiveFinal] = useState(null);
  const [pending, setPending] = useState(null);
  const toast = useToast();
  const socketRef = useRef(null);
  const waitingRef = useRef(null); // mã phòng đang chờ đối thủ
  const liveEventsRef = useRef({});
  const qStart = useRef(0);
  const locked = useRef(false);

  useEffect(() => {
    subjectService.list().then((r) => {
      setSubjects(r.data);
      setSubjectId(r.data[0]?._id || "");
    });
  }, []);

  // Chỉ bảng xếp hạng phụ thuộc môn; phần còn lại (hạng, số liệu, thách đấu) giữ nguyên khi đổi môn
  // nên không xoá dữ liệu cũ: trang không co lại rồi bung ra, và bỏ qua kết quả đến muộn của môn trước.
  const overviewReq = useRef(0);
  const [switching, setSwitching] = useState(false);

  const loadOverview = useCallback(() => {
    if (!subjectId) return Promise.resolve();
    const req = ++overviewReq.current;
    return arenaService
      .overview(subjectId)
      .then((r) => {
        if (req === overviewReq.current) setOv(r.data);
      })
      .catch((e) => {
        if (req === overviewReq.current) setError(e.apiMessage || "Không tải được Đấu trường");
      });
  }, [subjectId]);

  useEffect(() => {
    if (!subjectId) return;
    setSwitching(true);
    loadOverview().finally(() => setSwitching(false));
  }, [loadOverview, subjectId]);

  const secondsPerQuestion = run?.secondsPerQuestion || 20;

  useEffect(() => {
    if (phase !== "play" || !run) return undefined;
    const q = run.questions[idx];
    if (q?.type === "listen_choice") speakQuestionText(q.audioText || q.text);
    return () => stopSpeaking();
  }, [phase, run, idx]);

  // Ở sảnh, mọi lời báo hiện thành hộp thông báo giữa màn hình.
  useEffect(() => {
    if (!error || phase !== "lobby") return;
    dialog.alert({ message: error });
    setError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error, phase]);

  // ---- vào trận ----
  function beginRun(data) { // [ĐT] vào trận: đặt lại trạng thái, bắt đầu đếm giờ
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
    setLive(null);
    setLiveFinal(null);
    setPending(null);
    setPhase("play");
  }

  async function startLive() {
    setError("");
    setBusy("live");
    try {
      // tab để mở từ trước khi web cập nhật: tải bản mới rồi mới vào đấu
      if (await reloadIfOutdated({ force: true })) return;
      const data = (await arenaService.liveQueue(subjectId)).data;
      setPending(data);
      setLive({ challengeId: data.challengeId, opponentName: data.opponentName || null });
      // ghép được ngay thì vào phòng luôn (máy chủ đếm 3-2-1 chung cho cả hai)
      setPhase(data.matched ? "live" : "matching");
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

  // Đang tìm đối thủ: vào phòng ngay khi ghép được.
  function enterRoom(opponentName) {
    waitingRef.current = null;
    setLive((l) => (l ? { ...l, opponentName } : l));
    setPhase("live");
  }

  async function checkWaiting() {
    const id = waitingRef.current;
    if (!id) return;
    try {
      const st = (await arenaService.liveStatus(id)).data;
      if (waitingRef.current !== id) return;
      if (st.state === "expired") {
        waitingRef.current = null;
        setError("Chưa có bạn nào cùng tìm trận. Thử lại sau nhé!");
        setPending(null);
        setPhase("lobby");
      } else if (st.state !== "waiting") enterRoom(st.opponentName);
    } catch {
      // mạng chập chờn: thử lại ở lần sau
    }
  }

  // Máy chủ báo tin tức thời. Gán lại mỗi lần vẽ để luôn dùng giá trị mới nhất.
  liveEventsRef.current = {
    connect: () => {
      if (!waitingRef.current) return;
      socketRef.current?.emit("arena:waiting", { challengeId: waitingRef.current });
      checkWaiting(); // có thể đã ghép trong lúc chưa nối xong
    },
    matched: (d) => {
      if (d.challengeId === waitingRef.current) enterRoom(d.opponentName);
    },
    changed: (d) => {
      loadOverview();
      window.dispatchEvent(new Event("notifications-changed"));
      if (d?.title && phase === "lobby") toast.info(d.title);
    },
  };

  useEffect(() => {
    const socket = openArenaSocket();
    socketRef.current = socket;
    socket.on("connect", () => liveEventsRef.current.connect());
    socket.on("arena:matched", (d) => liveEventsRef.current.matched(d));
    socket.on("arena:changed", (d) => liveEventsRef.current.changed(d));
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, []);

  // Trong lúc chờ: báo cho máy chủ, và hỏi lại thưa (dự phòng khi mất kết nối socket).
  useEffect(() => {
    if (phase !== "matching" || !pending) return undefined;
    waitingRef.current = pending.challengeId;
    socketRef.current?.emit("arena:waiting", { challengeId: pending.challengeId });
    checkWaiting();
    const t = setInterval(checkWaiting, 4000);
    return () => {
      clearInterval(t);
      waitingRef.current = null;
      socketRef.current?.emit("arena:waiting", null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, pending]);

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

  async function startSolo() { // [ĐT] nút Chơi ngay
    setError("");
    setBusy("solo");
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
        const res = (await arenaService.answer(run.runId, { question: q._id, selectedIndex, ms })).data; // [ĐT] gửi đáp án lên server chấm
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
      if (left <= 0) submitAnswer(-1); // [ĐT] hết 30 giây → tự gửi -1 (tính sai)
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
      const res = (await arenaService.finish(run.runId)).data; // [ĐT] xong câu 10 → kết thúc lượt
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

  async function quitRun() { // [ĐT] nút Thoát → gọi finish, câu chưa làm tính sai
    const msg = run?.challengeId
      ? "Thoát trận thách đấu? Các câu chưa làm tính là sai và nộp bài luôn."
      : "Thoát giữa chừng? Các câu chưa làm tính là sai.";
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
      const res = (await arenaService.fifty(run.runId, run.questions[idx]._id)).data; // [ĐT] nút 50:50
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
      <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-gradient-to-b from-violet-50 to-sky-50 p-4">
        <div className="m-auto w-full max-w-xl rounded-[1.5rem] bg-white p-8 text-center shadow-elevation-2">
          <OwlMascot className="mx-auto h-24 w-24" />
          <p className="mt-3 font-display text-2xl font-black text-slate-800">Đang tìm đối thủ…</p>
          <p className="mt-1 font-semibold text-slate-500">Chờ một bạn cùng lớp, cùng môn {subjectName}. Tối đa 2 phút.</p>
          <div className="mt-4 flex justify-center"><Spinner /></div>
          <button type="button" onClick={cancelLive} className="mt-5 rounded-full border-2 border-slate-200 px-6 py-2.5 font-display font-black text-slate-600 hover:border-red-300 hover:text-red-500">
            Huỷ tìm trận
          </button>
        </div>
      </div>
    );
  }

  // ====================== MÀN ĐẤU TRỰC TUYẾN (REALTIME) ======================
  if (phase === "live" && live?.challengeId) {
    return (
      <LiveMatch
        challengeId={live.challengeId}
        opponentName={live.opponentName}
        subjectName={subjectName}
        onEnd={(res, final) => {
          setResult(res);
          setLiveFinal(final);
          setPending(null);
          setPhase("result");
          refreshUser?.().catch?.(() => {});
          loadOverview();
        }}
        onLeave={() => {
          setPending(null);
          setLive(null);
          setPhase("lobby");
          refreshUser?.().catch?.(() => {});
          loadOverview();
        }}
      />
    );
  }

  // ====================== MÀN CHƠI ======================
  if (phase === "play" && run) {
    const q = run.questions[idx];
    const isFifty = q.choices.length >= 3;
    const choiceImgs = hasChoiceImages(q);
    return (
      <MatchScreen busy={busy} choiceImgs={choiceImgs} combo={combo} error={error} feedback={feedback} hidden={hidden} idx={idx} isFifty={isFifty} lifeUsed={lifeUsed} marks={marks} picked={picked} q={q} quitRun={quitRun} remaining={remaining} run={run} score={score} secondsPerQuestion={secondsPerQuestion} subjectName={subjectName} submitAnswer={submitAnswer} useFifty={useFifty} />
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
    const scoreLine = duel?.theirScore !== undefined ? `Số câu đúng: Em ${result.score} – ${duel.theirScore} ${oppName}` : "";
    const sameScore = duel?.theirScore === result.score;
    const banner =
      rawDuel?.live && !duel.result
        ? { text: "Em đã về đích", cls: "from-violet-500 to-indigo-600", sub: `Đang chờ ${oppName} làm xong để chốt kết quả.` }
        : duel?.role === "opponent"
        ? duel.result === "win"
          ? { text: `Em thắng ${oppName}!`, cls: "from-amber-400 to-orange-500", sub: `${scoreLine}${sameScore ? " · em nhanh hơn" : ""}` }
          : duel.result === "draw"
          ? { text: "Hoà nhau", cls: "from-sky-400 to-indigo-500", sub: `${scoreLine} · cùng thời gian` }
          : { text: `${oppName.charAt(0).toUpperCase()}${oppName.slice(1)} thắng trận này`, cls: "from-slate-500 to-slate-700", sub: `${scoreLine}${sameScore ? " · bạn ấy nhanh hơn" : ""}. Luyện thêm rồi thách đấu lại nhé.` }
        : duel?.role === "creator"
        ? {
            text: "Đã gửi thách đấu",
            cls: "from-violet-500 to-indigo-600",
            sub: `${duel.direct ? "Bạn ấy" : "Các bạn trong lớp"} có ${duel.hours || 24} giờ để nhận lời. Có kết quả, bị từ chối hay hết hạn em đều được báo.`,
          }
        : { text: result.score >= 9 ? "Xuất sắc!" : result.score >= 6 ? "Giỏi lắm!" : "Cố lên nào!", cls: "from-primary to-sky-500", sub: `${subjectName} · ${result.total} câu` };
    return (
      <div>
        <div className="page">
          <MatchResult banner={banner} loadOverview={loadOverview} ov={ov} result={result} setOv={setOv} setPhase={setPhase} />
        </div>
      </div>
    );
  }

  // ====================== SẢNH ======================
  const tier = ov?.tier;
  return (
    <div>
      <ArenaLobby acceptChallenge={acceptChallenge} allNotes={allNotes} busy={busy} cancelChallenge={cancelChallenge} declineChallenge={declineChallenge} duelCardRef={duelCardRef} duelOpen={duelOpen} friends={friends} loadOverview={loadOverview} openDuelPicker={openDuelPicker} ov={ov} setAllNotes={setAllNotes} setDuelOpen={setDuelOpen} setSubjectId={setSubjectId} setTarget={setTarget} startChallenge={startChallenge} startLive={startLive} startSolo={startSolo} subjectId={subjectId} subjectName={subjectName} subjects={subjects} switching={switching} target={target} tier={tier} user={user} />
    </div>
  );
}
