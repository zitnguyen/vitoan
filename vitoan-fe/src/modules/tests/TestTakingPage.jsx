import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useBlocker, useNavigate, useParams } from "react-router-dom";
import { ChevronLeft, AlertCircle, Clock, ClipboardCheck, PlayCircle, Trophy, History, Flag } from "../../components/ui/icons.jsx";
import { testService, testAttemptService } from "../../api/services";
import FocusShell from "../../components/layout/FocusShell.jsx";
import TestLockedView from "./TestLockedView.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import Button from "../../components/ui/Button.jsx";
import { hasChoiceImages } from "../practice/QuestionStage.jsx";
import { stopSpeaking, FILL_TYPES } from "../../lib/speech.js";
import { cn, shuffleArray } from "../../lib/utils";
import { useDialog } from "../../context/DialogContext.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import Overlay from "../../components/ui/Overlay.jsx";
import { TEST_TYPE_LABEL, LEVEL_LABEL, formatDuration } from "./testTakingShared.js";
import TakingBody from "./TakingBody.jsx";

export default function TestTakingPage() {
  const dialog = useDialog();
  const { refreshUser } = useAuth();
  const { testId } = useParams();
  const navigate = useNavigate();
  const [test, setTest] = useState(null);
  const [history, setHistory] = useState([]);
  const [started, setStarted] = useState(false);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [started]);
  const [current, setCurrent] = useState(0);
  const questionBoxRef = useRef(null);
  useEffect(() => {
    if (questionBoxRef.current) questionBoxRef.current.scrollTop = 0;
  }, [current]);
  const [answers, setAnswers] = useState({});
  // Câu gắn cờ "phân vân": nhớ trong phiên làm bài, lỡ tải lại trang vẫn còn.
  const flagKey = `vitoan_test_flags:${testId}`;
  const [flags, setFlags] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(flagKey)) || {};
    } catch {
      return {};
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(flagKey, JSON.stringify(flags));
    } catch {
      // trình duyệt chặn lưu trữ: bỏ qua
    }
  }, [flags, flagKey]);
  // Phím tắt: F = gắn/bỏ cờ câu đang xem
  useEffect(() => {
    if (!started) return undefined;
    const onKey = (e) => {
      if (e.target.closest?.("input, textarea, select") || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        document.getElementById("flag-toggle")?.click();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [started]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [lock, setLock] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const submittedRef = useRef(false);

  useEffect(() => {
    setLoading(true);
    Promise.all([testService.getOne(testId), testAttemptService.myHistory({ test: testId }).catch(() => ({ data: [] }))])
      .then(([testRes, historyRes]) => {
        setTest({ ...testRes.data, questions: shuffleArray(testRes.data.questions) });
        setHistory(historyRes.data);
        setLoading(false);
      })
      .catch((err) => {
        setLoadError(err.apiMessage || "Không thể tải bài kiểm tra");
        setLock(err.response?.data?.lock || null);
        setLoading(false);
      });
  }, [testId]);

  useEffect(() => {
    if (!started) return undefined;
    const startedAt = Date.now();
    const timer = setInterval(() => setElapsed(Math.round((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [started]);

  // Đang làm bài mà lỡ đóng tab/tải lại trang → hỏi lại để tránh mất bài.
  useEffect(() => {
    if (!started) return undefined;
    const warn = (e) => {
      if (submittedRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [started]);

  const leavingRef = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => started && !submittedRef.current && !leavingRef.current && currentLocation.pathname !== nextLocation.pathname
  );
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    dialog
      .confirm({ message: "Em đang làm bài kiểm tra. Rời khỏi trang này thì bài làm hiện tại sẽ không được lưu. Em vẫn muốn thoát?", danger: true, confirmText: "Thoát", cancelText: "Làm tiếp" })
      .then((ok) => (ok ? blocker.proceed() : blocker.reset()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocker.state]);

  useEffect(() => () => stopSpeaking(), []);
  useEffect(() => stopSpeaking(), [current]);

  const handleSubmit = useCallback(async () => {
    if (submittedRef.current || !test) return;
    submittedRef.current = true;
    setSubmitting(true);
    try {
      const payload = {
        test: testId,
        durationSeconds: elapsed,
        answers: test.questions.map((q) =>
          q.type === "multi_choice"
            ? { question: q._id, selectedIndexes: Array.isArray(answers[q._id]) ? answers[q._id] : [] }
            : FILL_TYPES.includes(q.type)
            ? { question: q._id, textAnswer: (answers[q._id] || "").trim() }
            : { question: q._id, selectedIndex: answers[q._id] ?? -1 }
        ),
      };
      const res = await testAttemptService.submit(payload);
      try {
        sessionStorage.removeItem(`vitoan_test_flags:${testId}`);
      } catch {
        // bỏ qua
      }
      if (res.pointsEarned > 0) refreshUser?.().catch?.(() => {});
      navigate(`/kiem-tra/ket-qua/${res.data._id}`, { replace: true, state: { newBadges: res.newBadges, pointsEarned: res.pointsEarned, previousBest: res.previousBest } });
    } catch {
      submittedRef.current = false;
      setSubmitting(false);
    }
  }, [answers, elapsed, navigate, refreshUser, test, testId]);

  // Hết giờ → tự nộp bài.
  const timeUp = started && test?.timeLimitSeconds > 0 && elapsed >= test.timeLimitSeconds;
  useEffect(() => {
    if (timeUp) handleSubmit();
  }, [timeUp, handleSubmit]);

  if (loading) {
    return (
      <FocusShell>
        <div className="flex min-h-[70vh] items-center justify-center">
          <Spinner />
        </div>
      </FocusShell>
    );
  }

  if (loadError || !test) {
    return <TestLockedView lock={lock} message={loadError} />;
  }

  const backTo =
    test.chapter && test.grade?.slug && test.subject?.slug
      ? `/lop/${test.grade.slug}/${test.subject.slug}?chu-de=${test.chapter._id}`
      : `/kiem-tra${test.subject?.slug ? `?mon=${test.subject.slug}` : ""}`;
  const subtitle = [
    test.subject?.name,
    test.grade?.name,
    test.chapter?.title || (test.testType !== "topic" ? `Học kỳ ${test.semester || 1}` : null),
  ]
    .filter(Boolean)
    .join(" · ");

  if (test.questions.length === 0) {
    return <TestLockedView message="Bài kiểm tra này chưa có câu hỏi" />;
  }

  // ===== Màn hình bắt đầu: thông tin bài + kết quả các lần làm trước =====
  if (!started) {
    const best = history.reduce((m, a) => Math.max(m, a.score), 0);
    return (
      <div className="page">
        <Link to={backTo} className="inline-flex items-center gap-1 text-sm font-bold text-slate-500 hover:text-primary">
          <ChevronLeft className="h-4 w-4" /> Quay lại
        </Link>
        <div className="mt-3 overflow-clip rounded-3xl bg-white shadow-elevation-2">
          <div className="relative overflow-clip p-6 sm:p-8" style={{ background: "linear-gradient(120deg,#fff0bf 0%,#ffe3c4 55%,#ffe0e0 100%)" }}>
            <div aria-hidden className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-white/50 blur-2xl" />
            <p className="relative flex w-fit items-center gap-2 rounded-full bg-white/85 px-3 py-1 text-sm font-black uppercase tracking-wide text-amber-700">
              <ClipboardCheck className="h-4 w-4" /> {TEST_TYPE_LABEL[test.testType] || "Kiểm tra"}
            </p>
            <h1 className="relative mt-3 max-w-2xl font-display text-3xl font-black text-[#0b2340] sm:text-4xl">{test.title}</h1>
            {subtitle && <p className="relative mt-2 w-fit rounded-full bg-white/85 px-3 py-0.5 font-bold text-ink">{subtitle}</p>}
          </div>
          <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 border-b border-slate-100 text-center sm:grid-cols-4 sm:divide-y-0">
            <div className="p-4">
              <p className="text-xs font-bold uppercase text-slate-400">Số câu</p>
              <p className="font-display text-h3 text-slate-800">{test.questions.length}</p>
            </div>
            <div className="p-4">
              <p className="text-xs font-bold uppercase text-slate-400">Thời gian</p>
              <p className="font-display text-h3 text-slate-800">
                {test.timeLimitSeconds > 0 ? `${Math.round(test.timeLimitSeconds / 60)} phút` : "Tự do"}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs font-bold uppercase text-slate-400">Mức độ</p>
              <p className="font-display text-h3 text-slate-800">{LEVEL_LABEL[test.level] || "—"}</p>
            </div>
            <div className="p-4">
              <p className="text-xs font-bold uppercase text-slate-400">Đã làm</p>
              <p className="font-display text-h3 text-slate-800">{history.length} lần</p>
            </div>
          </div>
          <div className="p-6">
            {history.length > 0 && (
              <div className="mb-5">
                <p className="flex items-center gap-1.5 text-sm font-bold text-slate-600">
                  <History className="h-4 w-4" /> Kết quả các lần kiểm tra trước
                  <span className="ml-auto flex items-center gap-1 text-primary">
                    <Trophy className="h-4 w-4" /> Cao nhất: {best}/{history[0].totalQuestions}
                  </span>
                </p>
                <div className="mt-2 space-y-1.5">
                  {history.slice(0, 5).map((a, idx) => (
                    <Link
                      key={a._id}
                      to={`/kiem-tra/ket-qua/${a._id}`}
                      className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm hover:bg-slate-100"
                    >
                      <span className="text-slate-600">
                        Lần {history.length - idx} · {new Date(a.createdAt).toLocaleString("vi-VN")}
                      </span>
                      <span className="font-bold text-slate-800">
                        {a.score}/{a.totalQuestions} <span className="font-semibold text-secondary">Xem lại ›</span>
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
            {history.length > 0 && (
              <Link
                to={`/kiem-tra/ket-qua/${history[0]._id}`}
                className="mb-4 flex items-center justify-center gap-2 rounded-2xl border-2 border-secondary/40 bg-secondary/5 px-4 py-3 font-display font-bold text-secondary transition hover:bg-secondary/10"
              >
                <History className="h-5 w-5" /> Quay lại bản lưu bài kiểm tra mới nhất ({history[0].score}/{history[0].totalQuestions} ·{" "}
                {new Date(history[0].createdAt).toLocaleString("vi-VN")})
              </Link>
            )}
            <ul className="space-y-1.5 text-sm text-slate-600">
              <li>• Chọn số câu trong “Danh sách câu hỏi” để chuyển nhanh; có thể quay lại đổi đáp án bất cứ lúc nào.</li>
              <li>• {test.timeLimitSeconds > 0 ? "Hết thời gian, hệ thống sẽ tự nộp bài." : "Không giới hạn thời gian, làm cẩn thận nhé."}</li>
            </ul>
            <Button onClick={() => setStarted(true)} className="mt-5 w-full rounded-2xl py-3 text-base">
              <PlayCircle className="h-5 w-5" /> {history.length > 0 ? `Làm lại (lần ${history.length + 1})` : "Bắt đầu làm bài"}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const total = test.questions.length;
  const question = test.questions[current];
  const isFillQuestion = FILL_TYPES.includes(question.type);
  const isMulti = question.type === "multi_choice";
  const selected = answers[question._id];
  const isPicked = (idx) => (isMulti ? Array.isArray(selected) && selected.includes(idx) : selected === idx);
  const remaining = test.timeLimitSeconds > 0 ? test.timeLimitSeconds - elapsed : null;
  const lowTime = remaining !== null && remaining <= 60;

  function isAnswered(q) {
    const v = answers[q._id];
    if (FILL_TYPES.includes(q.type)) return typeof v === "string" && v.trim().length > 0;
    if (q.type === "multi_choice") return Array.isArray(v) && v.length > 0;
    return v !== undefined;
  }
  const answeredCount = test.questions.filter(isAnswered).length;
  const unanswered = test.questions.map((q, idx) => (isAnswered(q) ? null : idx)).filter((v) => v !== null);

  const flaggedIdx = test.questions.map((q, idx) => (flags[q._id] ? idx : null)).filter((v) => v !== null);
  function toggleFlag() {
    setFlags((f) => ({ ...f, [question._id]: !f[question._id] }));
  }
  // Nhảy tới câu gắn cờ kế tiếp (vòng lại từ đầu nếu hết)
  function goNextFlag() {
    if (flaggedIdx.length === 0) return;
    setCurrent(flaggedIdx.find((i) => i > current) ?? flaggedIdx[0]);
  }

  function setAnswer(value) {
    setAnswers((a) => ({ ...a, [question._id]: value }));
  }
  function pickChoice(idx) {
    if (!isMulti) return setAnswer(idx);
    const cur = Array.isArray(selected) ? selected : [];
    setAnswer(cur.includes(idx) ? cur.filter((i) => i !== idx) : [...cur, idx].sort());
  }

  const choiceImgs = hasChoiceImages(question);

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      {/* Tiêu đề bài + thanh tiến độ */}
      <div className="relative z-30 shrink-0 border-b border-slate-200/70 bg-white/95 shadow-[0_6px_20px_-14px_rgba(11,35,64,0.35)] backdrop-blur">
        <div className="mx-auto flex max-w-[92rem] lg:px-8 items-center gap-3 px-4 py-2.5">
          <button
            type="button"
            title="Thoát bài kiểm tra"
            onClick={async () => (await dialog.confirm({ message: "Thoát bài kiểm tra? Bài làm hiện tại sẽ không được lưu.", danger: true, confirmText: "Thoát", cancelText: "Làm tiếp" })) && ((leavingRef.current = true), navigate(backTo))}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1 text-center">
            <p className="truncate font-display text-lg font-extrabold uppercase text-primary sm:text-xl">{test.title}</p>
            <p className="truncate text-xs font-semibold text-slate-400">{subtitle}</p>
          </div>
          <span
            className={cn(
              "flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-sm font-bold text-white lg:hidden",
              lowTime ? "bg-red-500" : "bg-primary"
            )}
          >
            <Clock className="h-4 w-4" /> {formatDuration(remaining !== null ? remaining : elapsed)}
          </span>
        </div>
        <div className="mx-auto flex max-w-[92rem] lg:px-8 items-center gap-3 px-4 pb-2.5">
          <div className="h-2.5 flex-1 overflow-clip rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(answeredCount / total) * 100}%` }} />
          </div>
          <span className="shrink-0 text-sm font-bold text-slate-500">
            Đã làm {answeredCount}/{total} câu
          </span>
        </div>
      </div>

      <TakingBody choiceImgs={choiceImgs} current={current} elapsed={elapsed} flaggedIdx={flaggedIdx} flags={flags} goNextFlag={goNextFlag} isAnswered={isAnswered} isFillQuestion={isFillQuestion} isMulti={isMulti} isPicked={isPicked} lowTime={lowTime} pickChoice={pickChoice} question={question} questionBoxRef={questionBoxRef} remaining={remaining} selected={selected} setAnswer={setAnswer} setConfirmOpen={setConfirmOpen} setCurrent={setCurrent} submitting={submitting} test={test} toggleFlag={toggleFlag} total={total} />

      {confirmOpen && (
        <Overlay onClose={() => setConfirmOpen(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4" onClick={() => setConfirmOpen(false)}>
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-elevation-3" onClick={(e) => e.stopPropagation()}>
            <p className="font-display text-h3 text-slate-800">Nộp bài kiểm tra?</p>
            <p className="mt-1 text-sm text-slate-500">
              Đã làm {answeredCount}/{total} câu · thời gian {formatDuration(elapsed)}
            </p>
            {remaining !== null && (
              <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                Còn {formatDuration(remaining)}
              </p>
            )}
            {flaggedIdx.length > 0 && (
              <p className="mt-2 flex items-start gap-1.5 text-sm text-amber-700">
                <Flag className="mt-0.5 h-4 w-4 shrink-0 fill-amber-400" />
                Có {flaggedIdx.length} câu đang gắn cờ cần xem lại:{" "}
                {flaggedIdx.slice(0, 10).map((i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setConfirmOpen(false);
                      setCurrent(i);
                    }}
                    className="mx-0.5 rounded bg-amber-100 px-1.5 font-black text-amber-800 hover:bg-amber-200"
                  >
                    {i + 1}
                  </button>
                ))}
                {flaggedIdx.length > 10 ? "…" : ""}
              </p>
            )}
            {unanswered.length > 0 && (
              <p className="mt-2 flex items-start gap-1.5 text-sm text-amber-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                Còn {unanswered.length} câu chưa làm: {unanswered.slice(0, 10).map((i) => i + 1).join(", ")}
                {unanswered.length > 10 ? "…" : ""}
              </p>
            )}
            <div className="mt-5 flex gap-2">
              <Button variant="outline" onClick={() => setConfirmOpen(false)} className="flex-1">
                Làm tiếp
              </Button>
              <Button
                onClick={() => {
                  setConfirmOpen(false);
                  handleSubmit();
                }}
                disabled={submitting}
                className="flex-1"
              >
                Nộp bài
              </Button>
            </div>
          </div>
        </Overlay>
      )}
    </div>
  );
}
