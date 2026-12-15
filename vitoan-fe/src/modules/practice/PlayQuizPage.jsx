import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Send, Lock, Clock, Star, Lightbulb, Check, X, Gem, RotateCcw, Trophy } from "../../components/ui/icons.jsx";
import { lessonService, questionService, attemptService, practiceSetService } from "../../api/services";
import { useAuth } from "../../context/AuthContext.jsx";
import FocusShell from "../../components/layout/FocusShell.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import Button from "../../components/ui/Button.jsx";
import QuizResultView from "./QuizResultView.jsx";
import { hasChoiceImages } from "./QuestionStage.jsx";
import OwlMascot from "../../components/illustrations/OwlMascot.jsx";
import AnswerFeedbackPopup from "./AnswerFeedbackPopup.jsx";
import { stopSpeaking, FILL_TYPES } from "../../lib/speech.js";
import { playCorrectSound, playWrongSound } from "../../lib/sound.js";
import { cn, shuffleArray } from "../../lib/utils";
import { useDialog } from "../../context/DialogContext.jsx";
import { POINTS_PER_CORRECT, PERFECT_BONUS, toPayloadAnswer, formatDuration } from "./quizShared.js";
import QuizStage from "./QuizStage.jsx";

const PILL = "flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 font-bold text-slate-600 shadow-elevation-1";

export default function PlayQuizPage() {
  const dialog = useDialog();
  const { lessonId, practiceSetId } = useParams();
  const isPracticeSet = !!practiceSetId;
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const isStudent = user?.role === "Student";
  const [meta, setMeta] = useState(null);
  const [record, setRecord] = useState(null);
  // Popup kết quả hiện ngay sau khi bấm "Kiểm tra".
  const [showFeedback, setShowFeedback] = useState(false);
  const [allQuestions, setAllQuestions] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [resumed, setResumed] = useState(false);
  const [current, setCurrent] = useState(0);
  const questionBoxRef = useRef(null);
  useEffect(() => {
    if (questionBoxRef.current) questionBoxRef.current.scrollTop = 0;
  }, [current]);
  const [answers, setAnswers] = useState({});
  const [checked, setChecked] = useState({});
  const [checking, setChecking] = useState(false);
  const [hints, setHints] = useState({});
  const [hintLoading, setHintLoading] = useState(false);
  const [hintError, setHintError] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [guestResult, setGuestResult] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const elapsedRef = useRef(0);

  useEffect(() => {
    const timer = setInterval(() => {
      elapsedRef.current += 1;
      setElapsed(elapsedRef.current);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setLoadError("");
      try {
        let info;
        let qs;
        if (isPracticeSet) {
          const res = await practiceSetService.getOne(practiceSetId);
          const li = res.data.lessonInfo;
          info = { title: res.data.title, lessonId: res.data.lesson, subject: li?.subject, grade: li?.grade };
          qs = res.data.questions;
        } else {
          const [lessonRes, questionsRes] = await Promise.all([
            lessonService.getOne(lessonId),
            questionService.listByLesson(lessonId),
          ]);
          info = { title: lessonRes.data.title, lessonId, subject: lessonRes.data.subject, grade: lessonRes.data.grade, randomCount: lessonRes.data.randomQuestionCount || 0 };
          qs = questionsRes.data;
        }
        if (cancelled) return;
        setMeta(info);
        setAllQuestions(qs);
        if (user?.role === "Student") {
          attemptService
            .record({ lesson: info.lessonId, practiceSet: practiceSetId || undefined })
            .then((r) => !cancelled && setRecord(r.data))
            .catch(() => {});
        }

        let progress = null;
        if (user?.role === "Student") {
          progress = (
            await attemptService
              .getProgress({ lesson: info.lessonId, practiceSet: practiceSetId || undefined })
              .catch(() => ({ data: null }))
          ).data;
        }
        const byId = new Map(qs.map((q) => [q._id, q]));
        const ordered = progress?.questionOrder?.map((id) => byId.get(id)).filter(Boolean) || [];
        if (progress && ordered.length > 0 && ordered.length === progress.questionOrder.length && progress.answers.length > 0) {
          const restoredAnswers = {};
          const restoredChecked = {};
          for (const a of progress.answers) {
            const q = byId.get(a.question);
            if (!q) continue;
            restoredAnswers[a.question] =
              q.type === "multi_choice" ? a.selectedIndexes || [] : FILL_TYPES.includes(q.type) ? a.textAnswer : a.selectedIndex;
            restoredChecked[a.question] = { correct: a.correct };
          }
          setQuestions(ordered);
          setAnswers(restoredAnswers);
          setChecked(restoredChecked);
          setCurrent(Math.min(progress.current || 0, ordered.length - 1));
          elapsedRef.current = progress.elapsedSeconds || 0;
          setResumed(true);
        } else {
          // Bài có đặt "số câu ngẫu nhiên" → mỗi lượt chỉ bốc ngẫu nhiên từng đó câu.
          const picked = shuffleArray(qs);
          setQuestions(info.randomCount > 0 && info.randomCount < picked.length ? picked.slice(0, info.randomCount) : picked);
        }
      } catch (err) {
        if (!cancelled) setLoadError(err.apiMessage || "Không thể tải bài luyện tập");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, practiceSetId, isPracticeSet]);

  useEffect(() => {
    const q = questions[current];
    const r = q && checked[q._id];
    if (!q || !r || r.explanation !== undefined) return;
    const payload = toPayloadAnswer(q, answers[q._id]);
    questionService
      .checkAnswer(q._id, payload)
      .then((res) => setChecked((c) => ({ ...c, [q._id]: res.data })))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, questions]);

  const persist = useCallback(
    (nextAnswers, nextChecked, nextCurrent) => {
      if (!isStudent || !meta || questions.length === 0) return;
      attemptService
        .saveProgress({
          lesson: meta.lessonId,
          practiceSet: practiceSetId || undefined,
          questionOrder: questions.map((q) => q._id),
          answers: questions.filter((q) => nextChecked[q._id]).map((q) => toPayloadAnswer(q, nextAnswers[q._id])),
          current: nextCurrent,
          elapsedSeconds: elapsedRef.current,
        })
        .catch(() => {});
    },
    [isStudent, meta, practiceSetId, questions]
  );

  async function goTo(index) {
    setShowFeedback(false);
    setCurrent(index);
    persist(answers, checked, index);
  }

  async function restart() {
    if (!(await dialog.confirm({ message: "Làm lại từ đầu? Tiến trình đang làm dở sẽ bị xoá.", danger: true, confirmText: "Làm lại" }))) return;
    if (isStudent) {
      await attemptService.clearProgress({ lesson: meta.lessonId, practiceSet: practiceSetId || undefined }).catch(() => {});
    }
    {
      const picked = shuffleArray(allQuestions);
      const n = meta?.randomCount || 0;
      setQuestions(n > 0 && n < picked.length ? picked.slice(0, n) : picked);
    }
    setAnswers({});
    setChecked({});
    setHints({});
    setCurrent(0);
    elapsedRef.current = 0;
    setElapsed(0);
    setResumed(false);
  }

  useEffect(() => () => stopSpeaking(), []);
  useEffect(() => setHintError(""), [current]);
  useEffect(() => stopSpeaking(), [current]);

  if (loading) {
    return (
      <FocusShell>
        <div className="flex min-h-[70vh] items-center justify-center">
          <Spinner />
        </div>
      </FocusShell>
    );
  }

  if (loadError) {
    return (
      <FocusShell>
      <div className="mx-auto flex max-w-md flex-col items-center px-4 py-10 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <Lock className="h-7 w-7" />
        </span>
        <p className="mt-4 text-body-lg font-semibold text-slate-800">{loadError}</p>
        {user ? (
          <>
            <p className="mt-1 text-caption text-slate-500">Bài học có thể đã bị xoá hoặc không thuộc lớp của em.</p>
            <div className="mt-5"><Link to="/" className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark">Về trang chủ</Link></div>
          </>
        ) : (
          <>
          <p className="mt-1 text-caption text-slate-500">Đăng nhập hoặc đăng ký để tiếp tục luyện tập bài học này.</p>
        <div className="mt-5 flex gap-3">
          <Link to="/dang-nhap" className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:border-primary/40 hover:text-primary">
            Đăng nhập
          </Link>
          <Link to="/dang-ky" className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark">
            Đăng ký miễn phí
          </Link>
        </div>
          </>
        )}
      </div>
      </FocusShell>
    );
  }

  if (guestResult) {
    return (
      <div className="page">
        <QuizResultView attempt={guestResult} guest backTo={meta?.lessonId ? `/bai/${meta.lessonId}` : "/"} backLabel="Về bài học" />
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <FocusShell>
        <p className="mx-auto max-w-xl px-4 py-16 text-center text-xl font-semibold text-slate-500">Bài này chưa có câu hỏi.</p>
      </FocusShell>
    );
  }

  const question = questions[current];
  const isFillQuestion = FILL_TYPES.includes(question.type);
  const isMulti = question.type === "multi_choice";
  const selected = answers[question._id];
  const isPicked = (idx) => (isMulti ? Array.isArray(selected) && selected.includes(idx) : selected === idx);
  const letters = ["A", "B", "C", "D", "E", "F"];
  const currentResult = checked[question._id];
  const isLocked = !!currentResult;

  function isAnswered(q) {
    const v = answers[q._id];
    if (FILL_TYPES.includes(q.type)) return typeof v === "string" && v.trim().length > 0;
    if (q.type === "multi_choice") return Array.isArray(v) && v.length > 0;
    return v !== undefined;
  }
  const answeredCount = questions.filter(isAnswered).length;
  const currentAnswered = isAnswered(question);
  const correctCount = Object.values(checked).filter((r) => r.correct).length;
  const checkedCount = Object.keys(checked).length;
  const runningPoints = record
    ? Math.max(0, correctCount - record.best) * POINTS_PER_CORRECT +
      (questions.length > 0 && correctCount === questions.length && !record.hadPerfect ? PERFECT_BONUS : 0)
    : correctCount * POINTS_PER_CORRECT;
  const allChecked = checkedCount === questions.length;
  const nextUnchecked = questions.findIndex((q, idx) => idx > current && !checked[q._id]);
  const firstUnchecked = questions.findIndex((q) => !checked[q._id]);

  function selectChoice(index) {
    if (isLocked) return;
    if (isMulti) {
      setAnswers((a) => {
        const cur = Array.isArray(a[question._id]) ? a[question._id] : [];
        const next = cur.includes(index) ? cur.filter((i) => i !== index) : [...cur, index].sort();
        return { ...a, [question._id]: next };
      });
      return;
    }
    setAnswers((a) => ({ ...a, [question._id]: index }));
  }

  function setTextAnswer(value) {
    if (isLocked) return;
    setAnswers((a) => ({ ...a, [question._id]: value }));
  }

  async function handleGetHint() {
    if (hints[question._id]) return;
    setHintError("");
    setHintLoading(true);
    try {
      const res = await questionService.getHint(question._id);
      setHints((h) => ({ ...h, [question._id]: res.data.hint }));
    } catch (err) {
      setHintError(err.apiMessage || "Chưa thể lấy gợi ý lúc này, thử lại sau nhé.");
    } finally {
      setHintLoading(false);
    }
  }

  async function handleCheck() {
    setChecking(true);
    try {
      const payload = isMulti
        ? { selectedIndexes: selected || [] }
        : isFillQuestion
        ? { textAnswer: (selected || "").trim() }
        : { selectedIndex: selected };
      const res = await questionService.checkAnswer(question._id, payload);
      const nextChecked = { ...checked, [question._id]: res.data };
      setChecked(nextChecked);
      setShowFeedback(true);
      persist(answers, nextChecked, current);
      (res.data.correct ? playCorrectSound : playWrongSound)();
    } catch (err) {
      setHintError(err.apiMessage || "Chưa kiểm tra được, em thử lại nhé.");
    } finally {
      setChecking(false);
    }
  }

  async function handleSubmit() {
    setSubmitting(true);
    try {
      const payload = {
        lesson: meta.lessonId,
        ...(isPracticeSet ? { practiceSet: practiceSetId } : {}),
        durationSeconds: elapsedRef.current,
        answers: questions.map((q) => toPayloadAnswer(q, answers[q._id])),
      };
      if (isStudent) {
        const res = await attemptService.submit(payload);
        if (res.pointsEarned > 0) refreshUser?.().catch?.(() => {});
        navigate(`/ket-qua/${res.data._id}`, {
          replace: true,
          state: { newBadges: res.newBadges, pointsEarned: res.pointsEarned, previousBest: res.previousBest },
        });
      } else {
        const res = await attemptService.submitGuest(payload);
        setGuestResult(res.data);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const choiceImgs = hasChoiceImages(question);

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <div className="relative z-30 shrink-0 bg-gradient-to-r from-sky-400 via-blue-500 to-violet-500 px-4 py-2.5 shadow-[0_8px_24px_-12px_rgba(59,130,246,0.7)]">
        {/* Ba cột: nút về bên trái, tên bài ở giữa, điểm và đồng hồ bên phải */}
        <div className="mx-auto grid max-w-[92rem] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)] lg:px-8">
          <Link
            to={meta?.lessonId ? `/bai/${meta.lessonId}` : "/"}
            title="Quay lại bài học"
            aria-label="Quay lại bài học"
            className="flex h-10 w-fit items-center gap-1 justify-self-start rounded-full bg-white/15 px-2.5 font-bold text-white hover:bg-white/25 sm:pr-4"
          >
            <ChevronLeft className="h-5 w-5" />
            <span className="hidden text-sm sm:inline">Bài học</span>
          </Link>
          <div className="min-w-0 text-white sm:text-center">
            <p className="truncate text-xs font-bold uppercase tracking-wider text-white/80">
              {[meta?.subject?.name, meta?.grade?.name].filter(Boolean).join(" · ") || "Luyện tập"}
            </p>
            <h1 className="truncate font-display text-lg font-black">{meta?.title}</h1>
          </div>
          <div className="flex items-center gap-2 justify-self-end">
            {runningPoints > 0 && (
              <span title="Điểm tích luỹ lượt này" className="flex h-10 items-center gap-1 rounded-full bg-amber-400 px-3.5 font-black text-white">
                <Gem className="h-4 w-4" /> +{runningPoints}
              </span>
            )}
            <span title="Thời gian làm bài" className="hidden h-10 items-center gap-1.5 rounded-full bg-white px-4 font-black tabular-nums text-blue-600 sm:flex">
              <Clock className="h-4 w-4" /> {formatDuration(elapsed)}
            </span>
          </div>
        </div>
      </div>

      <div className="mx-auto flex min-h-0 w-full max-w-[92rem] lg:px-8 flex-1 flex-col px-4 pb-2 pt-3 sm:px-6">
        {/* Lộ trình làm bài: bấm để xem lại / nhảy tới câu */}
        <div className="mb-3 flex shrink-0 items-center gap-2 rounded-2xl bg-white p-2 shadow-elevation-1">
          <div className="flex flex-1 flex-wrap gap-1.5">
            {questions.map((q, idx) => {
              const r = checked[q._id];
              return (
                <button
                  key={q._id}
                  type="button"
                  onClick={() => goTo(idx)}
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition",
                    r
                      ? r.correct
                        ? "bg-emerald-500 text-white"
                        : "bg-rose-400 text-white"
                      : isAnswered(q)
                      ? "bg-secondary/20 text-secondary"
                      : "bg-slate-100 text-slate-500 hover:bg-slate-200",
                    idx === current && "ring-2 ring-secondary ring-offset-2"
                  )}
                >
                  {r ? r.correct ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" /> : idx + 1}
                </button>
              );
            })}
          </div>
          <div className="shrink-0 text-right">
            <p className="text-xs font-bold uppercase text-slate-400">Đúng</p>
            <p className="font-display text-lg font-extrabold text-emerald-600">
              <Star className="mb-0.5 inline h-4 w-4 fill-amber-400 text-amber-400" /> {correctCount}/{checkedCount}
            </p>
          </div>
        </div>

        {((isStudent && record) || resumed) && (
          <div className="mb-2 flex shrink-0 flex-wrap items-center justify-center gap-2 text-sm">
            {isStudent && record && (
              <>
                {record.attempts > 0 && (
                  <span className={PILL}>
                    <Trophy className="h-5 w-5" /> Kỷ lục <b className="text-ink">{Math.min(record.best, questions.length)} câu</b>
                  </span>
                )}
                <span className={PILL}>
                  <Gem className="h-5 w-5 text-sky-500" />
                  <b className="font-display text-base text-emerald-600">+{POINTS_PER_CORRECT}</b>
                  {record.attempts > 0 ? "mỗi câu vượt kỷ lục" : "mỗi câu đúng"}
                </span>
                {!record.hadPerfect && (
                  <span className={PILL}>
                    <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
                    <b className="font-display text-base text-amber-600">+{PERFECT_BONUS}</b> đúng hết
                  </span>
                )}
              </>
            )}
            {resumed && (
              <span className={cn(PILL, "sm:ml-auto")}>
                Đang làm dở {checkedCount}/{questions.length} câu
                <button type="button" onClick={restart} className="flex items-center gap-1 font-black text-secondary hover:underline">
                  <RotateCcw className="h-4 w-4" /> Làm lại từ đầu
                </button>
              </span>
            )}
          </div>
        )}

        <QuizStage answeredCount={answeredCount} choiceImgs={choiceImgs} current={current} currentResult={currentResult} handleGetHint={handleGetHint} hintError={hintError} hintLoading={hintLoading} hints={hints} isFillQuestion={isFillQuestion} isLocked={isLocked} isMulti={isMulti} isPicked={isPicked} letters={letters} question={question} questionBoxRef={questionBoxRef} questions={questions} selectChoice={selectChoice} selected={selected} setTextAnswer={setTextAnswer} />

        {isLocked && (
          <div
            className={cn(
              "mt-3 flex shrink-0 flex-wrap items-center gap-3 rounded-2xl px-4 py-2 ring-1",
              currentResult.correct ? "bg-emerald-50 ring-emerald-100" : "bg-rose-50 ring-rose-100"
            )}
          >
            <OwlMascot className="h-10 w-10 shrink-0" animated={false} covering={!currentResult.correct} />
            <p className={cn("flex-1 font-display font-bold", currentResult.correct ? "text-emerald-700" : "text-rose-600")}>
              {currentResult.correct ? "Em đã trả lời đúng câu này!" : "Câu này em trả lời chưa đúng."}
            </p>
            {!currentResult.correct && (
              <button
                type="button"
                onClick={() => setShowFeedback(true)}
                className="flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-sm font-bold text-amber-700 ring-1 ring-amber-200 hover:bg-amber-50"
              >
                <Lightbulb className="h-4 w-4 fill-amber-300 text-amber-500" /> Xem giải thích
              </button>
            )}
          </div>
        )}

        {isLocked && showFeedback && (
          <AnswerFeedbackPopup
            result={currentResult}
            correctAnswer={
              isFillQuestion
                ? currentResult.correctText
                : isMulti
                ? (currentResult.correctIndexes || []).map((i) => question.choices[i]).join(" · ")
                : question.choices[currentResult.correctIndex]
            }
            primaryLabel={
              allChecked
                ? submitting
                  ? "Đang nộp bài..."
                  : `Hoàn thành & nhận ${runningPoints} điểm`
                : nextUnchecked !== -1
                ? "Câu tiếp theo"
                : "Làm câu còn lại"
            }
            primaryIcon={allChecked ? "submit" : "next"}
            busy={submitting}
            onPrimary={() => (allChecked ? handleSubmit() : goTo(nextUnchecked !== -1 ? nextUnchecked : firstUnchecked))}
            onClose={() => setShowFeedback(false)}
          />
        )}

        {isLocked && (
          <div className="mt-3 shrink-0">
            {allChecked ? (
              <Button onClick={handleSubmit} disabled={submitting} className="rounded-full px-8">
                <Send className="h-4 w-4" /> {submitting ? "Đang nộp bài..." : `Hoàn thành & nhận ${runningPoints} điểm`}
              </Button>
            ) : (
              <Button onClick={() => goTo(nextUnchecked !== -1 ? nextUnchecked : firstUnchecked)} className="rounded-full px-8">
                {nextUnchecked !== -1 ? "Câu tiếp theo" : "Làm câu còn lại"} <ChevronRight className="h-4 w-4" />
              </Button>
            )}
          </div>
        )}

      </div>

        <div className="z-30 shrink-0 border-t border-slate-200/70 bg-white/90 backdrop-blur">
          <div className="mx-auto grid max-w-[92rem] lg:px-8 grid-cols-3 items-center gap-3 px-4 py-2.5 sm:px-6">
          <div>
            <Button variant="outline" disabled={current === 0} onClick={() => goTo(current - 1)} className="whitespace-nowrap rounded-full px-3 sm:px-5">
              <ChevronLeft className="h-4 w-4" /> Câu trước
            </Button>
          </div>
          <div className="flex justify-center">
            {!isLocked && (
              <Button onClick={handleCheck} disabled={!currentAnswered || checking} className="rounded-full px-8">
                {checking ? "Đang kiểm tra..." : "Kiểm tra"}
              </Button>
            )}
          </div>
          <div className="flex justify-end">
            <Button variant="outline" disabled={current >= questions.length - 1} onClick={() => goTo(current + 1)} className="whitespace-nowrap rounded-full px-3 sm:px-5">
              Câu sau <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          </div>
        </div>
    </div>
  );
}
