import { useCallback, useEffect, useRef, useState } from "react";
import useLockScroll from "../../lib/useLockScroll.js";
import { useLocation, useNavigate } from "react-router-dom";
import BackLink from "../../components/ui/BackLink.jsx";
import { RotateCcw, Gem, ChevronLeft, ChevronRight, Lightbulb } from "../../components/ui/icons.jsx";
import { reviewSessionService } from "../../api/services";
import { useAuth } from "../../context/AuthContext.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import Button from "../../components/ui/Button.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import OwlMascot from "../../components/illustrations/OwlMascot.jsx";
import { hasChoiceImages } from "./QuestionStage.jsx";
import QuizStage from "./QuizStage.jsx";
import AnswerFeedbackPopup from "./AnswerFeedbackPopup.jsx";
import { QuizHeader, QuestionNav, QuizBottomBar, ResultStrip, BACK_CLASS } from "./QuizChrome.jsx";
import { questionService } from "../../api/services";
import { playCorrectSound, playWrongSound } from "../../lib/sound.js";
import { stopSpeaking, FILL_TYPES } from "../../lib/speech.js";
import { cn } from "../../lib/utils";

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const TWO_COL = "grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_380px]";

export default function ReviewMistakesPage() {
  const { refreshUser } = useAuth();
  const [summary, setSummary] = useState(null); // { due, byLesson }
  const [questions, setQuestions] = useState(null); // null = chưa bắt đầu
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState({}); // questionId -> đáp án đã chọn / đã gõ
  const [checked, setChecked] = useState({}); // questionId -> kết quả máy chủ chấm
  const [showFeedback, setShowFeedback] = useState(false);
  const [hints, setHints] = useState({});
  const [hintLoading, setHintLoading] = useState(false);
  const [hintError, setHintError] = useState("");
  const questionBoxRef = useRef(null);
  const [stats, setStats] = useState({ right: 0, mastered: 0, points: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [finished, setFinished] = useState(false);
  useLockScroll(!!questions && !finished && questions.length > 0);
  // Bắt đầu / kết thúc lượt ôn / sang câu mới: về đầu trang.
  useEffect(() => {
    stopSpeaking();
    setHintError("");
    if (questionBoxRef.current) questionBoxRef.current.scrollTop = 0;
  }, [current]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [questions, finished]);

  const due = summary?.due ?? null;
  const loadSummary = useCallback(() => reviewSessionService.summary().then((r) => setSummary(r.data)).catch(() => setSummary({ due: 0, byLesson: [] })), []);
  useEffect(() => {
    loadSummary();
    return () => stopSpeaking();
  }, [loadSummary]);

  const subjectRef = useRef(undefined); // môn em chọn ở trang Ôn tập; "Ôn tiếp" và "Thử lại" giữ nguyên môn này
  async function start(lesson, subject = subjectRef.current) {
    setBusy(true);
    setError("");
    try {
      const res = await reviewSessionService.session(lesson, subject);
      if (res.data.questions.length === 0) {
        await loadSummary();
        if (lesson) setError("Bài này em không còn câu nào cần ôn");
        else if (subject) setError("Môn này em không còn câu nào cần ôn");
        return;
      }
      setQuestions(res.data.questions);
      setCurrent(0);
      setAnswers({});
      setChecked({});
      setHints({});
      setShowFeedback(false);
      setFinished(false);
      setStats({ right: 0, mastered: 0, points: 0 });
    } catch (e) {
      setError(e.apiMessage || "Chưa tải được câu hỏi");
    } finally {
      setBusy(false);
    }
  }

  // Vào từ trang Ôn tập hoặc nút "Ôn lại" ở Thống kê: ôn ngay (có chọn bài thì chỉ câu sai của bài đó).
  const location = useLocation();
  const navigate = useNavigate();
  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    const lesson = location.state?.lesson;
    subjectRef.current = location.state?.subject;
    if (location.state) navigate(location.pathname, { replace: true, state: null });
    start(lesson, subjectRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const q = questions?.[current];
  const isFill = q && FILL_TYPES.includes(q.type);
  const isMulti = q?.type === "multi_choice";
  const result = q ? checked[q._id] : undefined;
  const locked = !!result;
  const isAnswered = (item) => {
    const v = answers[item._id];
    if (FILL_TYPES.includes(item.type)) return typeof v === "string" && v.trim().length > 0;
    if (item.type === "multi_choice") return Array.isArray(v) && v.length > 0;
    return v !== undefined;
  };
  const answeredCount = (questions || []).filter(isAnswered).length;
  const allChecked = !!questions && Object.keys(checked).length === questions.length;
  const nextUnchecked = (questions || []).findIndex((item, i) => i > current && !checked[item._id]);
  const firstUnchecked = (questions || []).findIndex((item) => !checked[item._id]);

  async function check() {
    if (!q || locked || busy || !isAnswered(q)) return;
    const value = answers[q._id];
    const payload = isFill ? { question: q._id, textAnswer: value.trim() } : isMulti ? { question: q._id, selectedIndexes: value } : { question: q._id, selectedIndex: value };
    setBusy(true);
    setError("");
    try {
      const res = (await reviewSessionService.answer(payload)).data;
      setChecked((c) => ({ ...c, [q._id]: res }));
      setShowFeedback(true);
      (res.correct ? playCorrectSound : playWrongSound)();
      setStats((s) => ({ right: s.right + (res.correct ? 1 : 0), mastered: s.mastered + (res.mastered ? 1 : 0), points: s.points + res.pointsEarned }));
      setSummary((s) => ({ ...(s || { byLesson: [] }), due: res.totalDue }));
    } catch (e) {
      setError(e.apiMessage || "Không chấm được câu này");
    } finally {
      setBusy(false);
    }
  }

  function goTo(index) {
    setShowFeedback(false);
    setCurrent(index);
  }

  function finish() {
    stopSpeaking();
    setShowFeedback(false);
    setFinished(true);
    loadSummary();
    refreshUser?.().catch?.(() => {});
  }

  const goNext = () => (allChecked ? finish() : goTo(nextUnchecked !== -1 ? nextUnchecked : firstUnchecked));
  const nextLabel = allChecked ? "Hoàn thành lượt ôn" : nextUnchecked !== -1 ? "Câu tiếp theo" : "Làm câu còn lại";

  async function handleGetHint() {
    if (hints[q._id]) return;
    setHintError("");
    setHintLoading(true);
    try {
      const res = await questionService.getHint(q._id);
      setHints((h) => ({ ...h, [q._id]: res.data.hint }));
    } catch (err) {
      setHintError(err.apiMessage || "Chưa thể lấy gợi ý lúc này, thử lại sau nhé.");
    } finally {
      setHintLoading(false);
    }
  }

  const setAnswer = (value) => {
    if (!locked) setAnswers((a) => ({ ...a, [q._id]: value }));
  };
  // Câu chọn nhiều đáp án: bấm để chọn / bỏ chọn từng đáp án.
  const selectChoice = (index) => {
    if (locked) return;
    if (!isMulti) return setAnswer(index);
    setAnswers((a) => {
      const cur = Array.isArray(a[q._id]) ? a[q._id] : [];
      return { ...a, [q._id]: cur.includes(index) ? cur.filter((i) => i !== index) : [...cur, index].sort() };
    });
  };

  // Cột phải khi đang ôn / vừa ôn xong: tiến độ lượt này + mẹo
  const sidebar = (
    <aside className="space-y-5">
      <section className="rounded-[1.25rem] bg-white p-6 shadow-elevation-1">
        <h2 className="font-display text-xl font-black text-[#0b2340]">Lượt ôn này</h2>
        <div className="mt-3 grid grid-cols-5 gap-2">
          {(questions || []).map((item, i) => (
            <span key={item._id} className={cn("flex h-10 items-center justify-center rounded-xl font-display text-base font-black", checked[item._id]?.correct ? "bg-emerald-500 text-white" : checked[item._id] ? "bg-rose-400 text-white" : "bg-slate-100 text-slate-400")}>
              {i + 1}
            </span>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-emerald-50 px-2 py-2.5">
            <p className="font-display text-2xl font-black text-emerald-600">{stats.right}</p>
            <p className="text-xs font-bold text-slate-500">câu đúng</p>
          </div>
          <div className="rounded-2xl bg-violet-50 px-2 py-2.5">
            <p className="font-display text-2xl font-black text-violet-600">{stats.mastered}</p>
            <p className="text-xs font-bold text-slate-500">đã ôn xong</p>
          </div>
          <div className="rounded-2xl bg-sky-50 px-2 py-2.5">
            <p className="flex items-center justify-center gap-1 font-display text-2xl font-black text-sky-600">
              <Gem className="h-5 w-5" />+{stats.points}
            </p>
            <p className="text-xs font-bold text-slate-500">điểm</p>
          </div>
        </div>
        {due !== null && <p className="mt-4 text-center text-sm font-semibold text-slate-500">Còn <b className="text-slate-700">{due}</b> câu cần ôn</p>}
      </section>
    </aside>
  );

  // ===== Kết thúc một lượt ôn =====
  if (finished) {
    return (
      <div className="page">
        <div className={TWO_COL}>
          <section className="rounded-[1.5rem] bg-white p-8 text-center shadow-elevation-2 sm:p-10">
            <OwlMascot className="mx-auto h-32 w-32" />
            <p className="mt-3 font-display text-4xl font-black text-slate-800">Ôn xong rồi!</p>
            <p className="mt-2 text-lg font-semibold text-slate-500">
              Đúng {stats.right}/{questions.length} câu · đã ôn xong <b className="text-primary">{stats.mastered}</b> câu
            </p>
            {stats.points > 0 && (
              <p className="mx-auto mt-4 flex w-fit items-center gap-1.5 rounded-full bg-sky-50 px-5 py-2 text-lg font-bold text-sky-700">
                <Gem className="h-6 w-6" /> +{stats.points} điểm thưởng
              </p>
            )}
            <p className="mt-4 text-slate-500">{due > 0 ? `Còn ${due} câu cần ôn — mỗi ngày ôn một lượt là đủ nhé!` : "Em đã ôn hết các câu hay sai. Giỏi quá!"}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {due > 0 && (
                <Button onClick={() => start()} className="rounded-full px-8 py-3 text-lg">
                  <RotateCcw className="h-5 w-5" /> Ôn tiếp
                </Button>
              )}
              <Button to="/on-tap" variant="outline" className="rounded-full px-8 py-3 text-lg">Về Ôn tập</Button>
            </div>
          </section>
          {sidebar}
        </div>
      </div>
    );
  }

  // ===== Đang ôn — cùng khung với màn Luyện tập =====
  if (q) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-gradient-to-b from-violet-50 to-sky-50">
        <QuizHeader
          back={
            // Mỗi câu đã chấm được lưu ngay nên rời đi không mất gì: dùng "Quay lại" như màn Luyện tập.
            <BackLink fallback="/on-tap" title="Quay lại" aria-label="Quay lại" className={BACK_CLASS}>
              <ChevronLeft className="h-5 w-5" />
              <span className="hidden text-sm sm:inline">Quay lại</span>
            </BackLink>
          }
          eyebrow="Ôn tập"
          title="Ôn lại câu sai"
          right={
            stats.points > 0 && (
              <span title="Điểm tích luỹ lượt này" className="flex h-10 items-center gap-1 rounded-full bg-amber-400 px-3.5 font-black text-white">
                <Gem className="h-4 w-4" /> +{stats.points}
              </span>
            )
          }
        />

        <div className="mx-auto flex min-h-0 w-full max-w-[92rem] flex-1 flex-col px-4 pb-2 pt-3 sm:px-6 lg:px-8">
          <QuestionNav questions={questions} checked={checked} current={current} isAnswered={isAnswered} onSelect={goTo} />

          <QuizStage answeredCount={answeredCount} choiceImgs={hasChoiceImages(q)} current={current} currentResult={result} handleGetHint={handleGetHint} hintError={hintError} hintLoading={hintLoading} hints={hints} isFillQuestion={isFill} isLocked={locked} isMulti={isMulti} isPicked={(i) => (isMulti ? Array.isArray(answers[q._id]) && answers[q._id].includes(i) : answers[q._id] === i)} letters={LETTERS} question={q} questionBoxRef={questionBoxRef} questions={questions} selectChoice={selectChoice} selected={answers[q._id]} setTextAnswer={setAnswer} />

          {error && <p className="mt-2 shrink-0 text-sm font-semibold text-red-600">{error}</p>}
          {locked && (
            <>
              <ResultStrip
                correct={result.correct}
                message={result.correct ? "Đúng rồi — câu này hết cần ôn!" : "Câu này em trả lời chưa đúng, lát nữa em sẽ gặp lại."}
                onExplain={() => setShowFeedback(true)}
                owl={<OwlMascot className="h-10 w-10 shrink-0" animated={false} covering={!result.correct} />}
                explainIcon={<Lightbulb className="h-4 w-4 fill-amber-300 text-amber-500" />}
              />
              <div className="mt-3 shrink-0">
                <Button onClick={goNext} className="rounded-full px-8">
                  {nextLabel} <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </>
          )}
          {locked && showFeedback && (
            <AnswerFeedbackPopup
              result={result}
              correctAnswer={isFill ? result.correctText : isMulti ? (result.correctIndexes || []).map((i) => q.choices[i]).join(" · ") : q.choices[result.correctIndex]}
              primaryLabel={nextLabel}
              onPrimary={goNext}
              onClose={() => setShowFeedback(false)}
            />
          )}
        </div>

        <QuizBottomBar current={current} total={questions.length} onGo={goTo} locked={locked} canCheck={isAnswered(q)} checking={busy} onCheck={check} />
      </div>
    );
  }

  // ===== Chưa có câu nào để ôn / đang chuẩn bị =====
  // Vào từ trang Ôn tập thì ôn luôn, không qua thêm màn giới thiệu trùng nội dung.
  return (
    <div className="page">
      <PageHeader icon={RotateCcw} tone="violet" title="Ôn lại câu sai" />
      {due === null || busy ? (
        <div className="py-20"><Spinner /></div>
      ) : (
        <section className="mt-5 rounded-[1.5rem] bg-white p-10 text-center shadow-elevation-1 lg:flex lg:min-h-[calc(100dvh-11rem)] lg:flex-col lg:items-center lg:justify-center">
          <OwlMascot className="mx-auto h-32 w-32" />
          <p className="mt-3 font-display text-3xl font-black text-slate-800">{error || "Em chưa có câu nào cần ôn"}</p>
          {!error && <p className="mt-2 text-lg text-slate-500">Các câu em làm sai sẽ hiện ở đây.</p>}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {error && (
              <Button onClick={() => start()} className="rounded-full px-8 py-3 text-lg">
                Thử lại
              </Button>
            )}
            <Button to="/on-tap" variant={error ? "outline" : "primary"} className="rounded-full px-8 py-3 text-lg">Về Ôn tập</Button>
          </div>
        </section>
      )}
    </div>
  );
}
