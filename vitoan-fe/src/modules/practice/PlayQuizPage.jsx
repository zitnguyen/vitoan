import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import BackLink from "../../components/ui/BackLink.jsx";
import { ChevronLeft, ChevronRight, Send, Lock, Clock, Star, Lightbulb, Gem, RotateCcw, Trophy } from "../../components/ui/icons.jsx";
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
import { QuizHeader, QuestionNav, QuizBottomBar, ResultStrip, BACK_CLASS } from "./QuizChrome.jsx";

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
  // Popup kết quả hiện ngay sau khi bấm "Chấm câu".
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
      <QuizHeader
        back={
          <BackLink fallback={meta?.lessonId ? `/bai/${meta.lessonId}` : "/"} title="Quay lại" aria-label="Quay lại" className={BACK_CLASS}>
            <ChevronLeft className="h-5 w-5" />
            <span className="hidden text-sm sm:inline">Quay lại</span>
          </BackLink>
        }
        eyebrow={[meta?.subject?.name, meta?.grade?.name].filter(Boolean).join(" · ") || "Luyện tập"}
        title={meta?.title}
        right={
          <>
            {runningPoints > 0 && (
              <span title="Điểm tích luỹ lượt này" className="flex h-10 items-center gap-1 rounded-full bg-amber-400 px-3.5 font-black text-white">
                <Gem className="h-4 w-4" /> +{runningPoints}
              </span>
            )}
            <span title="Thời gian làm bài" className="hidden h-10 items-center gap-1.5 rounded-full bg-white px-4 font-black tabular-nums text-blue-600 sm:flex">
              <Clock className="h-4 w-4" /> {formatDuration(elapsed)}
            </span>
          </>
        }
      />

      <div className="mx-auto flex min-h-0 w-full max-w-[92rem] lg:px-8 flex-1 flex-col px-4 pb-2 pt-3 sm:px-6">
        <QuestionNav questions={questions} checked={checked} current={current} isAnswered={isAnswered} onSelect={goTo} />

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
          <ResultStrip
            correct={currentResult.correct}
            message={currentResult.correct ? "Em đã trả lời đúng câu này!" : "Câu này em trả lời chưa đúng."}
            onExplain={() => setShowFeedback(true)}
            owl={<OwlMascot className="h-10 w-10 shrink-0" animated={false} covering={!currentResult.correct} />}
            explainIcon={<Lightbulb className="h-4 w-4 fill-amber-300 text-amber-500" />}
          />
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
                  : runningPoints > 0 ? `Hoàn thành & nhận ${runningPoints} điểm` : "Hoàn thành & xem kết quả"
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
                <Send className="h-4 w-4" /> {submitting ? "Đang nộp bài..." : runningPoints > 0 ? `Hoàn thành & nhận ${runningPoints} điểm` : "Hoàn thành & xem kết quả"}
              </Button>
            ) : (
              <Button onClick={() => goTo(nextUnchecked !== -1 ? nextUnchecked : firstUnchecked)} className="rounded-full px-8">
                {nextUnchecked !== -1 ? "Câu tiếp theo" : "Làm câu còn lại"} <ChevronRight className="h-4 w-4" />
              </Button>
            )}
          </div>
        )}

      </div>

      <QuizBottomBar current={current} total={questions.length} onGo={goTo} locked={isLocked} canCheck={currentAnswered} checking={checking} onCheck={handleCheck} />
    </div>
  );
}
