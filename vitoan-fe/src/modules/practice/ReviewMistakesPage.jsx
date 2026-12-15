import { useCallback, useEffect, useState } from "react";
import useLockScroll from "../../lib/useLockScroll.js";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { RotateCcw, Gem, Volume2, ChevronLeft } from "../../components/ui/icons.jsx";
import { reviewSessionService } from "../../api/services";
import { useAuth } from "../../context/AuthContext.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import Button from "../../components/ui/Button.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import OwlMascot from "../../components/illustrations/OwlMascot.jsx";
import FillBlankPrompt from "./FillBlankPrompt.jsx";
import { ChoiceImage } from "./QuestionImage.jsx";
import QuestionStage, { choiceGridClass, hasChoiceImages } from "./QuestionStage.jsx";
import { playCorrectSound, playWrongSound } from "../../lib/sound.js";
import { speakQuestionText, stopSpeaking, FILL_TYPES } from "../../lib/speech.js";
import { cn } from "../../lib/utils";

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const TWO_COL = "grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_380px]";

export default function ReviewMistakesPage() {
  const { refreshUser } = useAuth();
  const [summary, setSummary] = useState(null); // { due, byLesson }
  const [questions, setQuestions] = useState(null); // null = chưa bắt đầu
  const [idx, setIdx] = useState(0);
  const [value, setValue] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [marks, setMarks] = useState([]);
  const [stats, setStats] = useState({ right: 0, mastered: 0, points: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [finished, setFinished] = useState(false);
  useLockScroll(!!questions && !finished && questions.length > 0);
  // Bắt đầu / kết thúc lượt ôn / sang câu mới: về đầu trang.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [questions, finished, idx]);

  const due = summary?.due ?? null;
  const loadSummary = useCallback(() => reviewSessionService.summary().then((r) => setSummary(r.data)).catch(() => setSummary({ due: 0, byLesson: [] })), []);
  useEffect(() => {
    loadSummary();
    return () => stopSpeaking();
  }, [loadSummary]);

  async function start(lesson) {
    setBusy(true);
    setError("");
    try {
      const res = await reviewSessionService.session(lesson);
      if (res.data.questions.length === 0) {
        await loadSummary();
        return;
      }
      setQuestions(res.data.questions);
      setIdx(0);
      setValue("");
      setFeedback(null);
      setMarks([]);
      setFinished(false);
      setStats({ right: 0, mastered: 0, points: 0 });
    } catch (e) {
      setError(e.apiMessage || "Chưa tải được câu hỏi");
    } finally {
      setBusy(false);
    }
  }

  // Đến từ nút "Ôn lại" ở trang Thống kê: vào thẳng câu sai của bài đó.
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const lesson = location.state?.lesson;
    if (!lesson) return;
    navigate(location.pathname, { replace: true, state: null });
    start(lesson);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  const q = questions?.[idx];
  const isFill = q && FILL_TYPES.includes(q.type);

  async function submit(choiceIdx) {
    if (!q || feedback || busy) return;
    const payload = isFill ? { question: q._id, textAnswer: value.trim() } : { question: q._id, selectedIndex: choiceIdx };
    if (isFill && !payload.textAnswer) return;
    setBusy(true);
    try {
      const res = (await reviewSessionService.answer(payload)).data;
      setFeedback({ ...res, picked: choiceIdx });
      setMarks((m) => [...m, res.correct]);
      (res.correct ? playCorrectSound : playWrongSound)();
      setStats((s) => ({ right: s.right + (res.correct ? 1 : 0), mastered: s.mastered + (res.mastered ? 1 : 0), points: s.points + res.pointsEarned }));
      setSummary((s) => ({ ...(s || { byLesson: [] }), due: res.totalDue }));
    } catch (e) {
      setError(e.apiMessage || "Không chấm được câu này");
    } finally {
      setBusy(false);
    }
  }

  function next() {
    stopSpeaking();
    if (idx + 1 >= questions.length) {
      setFinished(true);
      loadSummary();
      refreshUser?.().catch?.(() => {});
      return;
    }
    setIdx(idx + 1);
    setValue("");
    setFeedback(null);
  }

  // Cột phải khi đang ôn / vừa ôn xong: tiến độ lượt này + mẹo
  const sidebar = (
    <aside className="space-y-5">
      <section className="rounded-[1.25rem] bg-white p-6 shadow-elevation-1">
        <h2 className="font-display text-xl font-black text-[#0b2340]">Lượt ôn này</h2>
        <div className="mt-3 grid grid-cols-5 gap-2">
          {(questions || []).map((_, i) => (
            <span
              key={i}
              className={cn(
                "flex h-10 items-center justify-center rounded-xl font-display text-base font-black",
                marks[i] === true ? "bg-emerald-500 text-white" : marks[i] === false ? "bg-rose-400 text-white" : i === idx && !finished ? "bg-primary/15 text-primary ring-2 ring-primary/40" : "bg-slate-100 text-slate-400"
              )}
            >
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
            <p className="text-xs font-bold text-slate-500">đã nhớ chắc</p>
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
              Đúng {stats.right}/{questions.length} câu · đã nhớ chắc <b className="text-primary">{stats.mastered}</b> câu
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
                  <RotateCcw className="h-5 w-5" /> Ôn tiếp {due} câu
                </Button>
              )}
              <Button to="/" variant="outline" className="rounded-full px-8 py-3 text-lg">Về trang chủ</Button>
            </div>
          </section>
          {sidebar}
        </div>
      </div>
    );
  }

  // ===== Đang ôn — toàn màn hình, vừa khít một màn (không phải cuộn) =====
  if (q) {
    const choiceImgs = hasChoiceImages(q);
    return (
      <div className="fixed inset-0 z-40 flex flex-col bg-gradient-to-b from-violet-50 to-sky-50">
        <div className="mx-auto flex min-h-0 w-full max-w-[92rem] flex-1 flex-col p-3 sm:p-4 lg:px-8">
          <section className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-[1.5rem] bg-white p-4 shadow-elevation-2 sm:p-6">
            <div className="flex shrink-0 items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setQuestions(null);
                  setFeedback(null);
                  loadSummary();
                }}
                title="Dừng ôn"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <p className="font-display text-xl font-black text-slate-800">
                Câu {idx + 1}/{questions.length}
              </p>
              <div className="flex flex-1 gap-1.5">
                {questions.map((_, i) => (
                  <span key={i} className={cn("h-2.5 flex-1 rounded-full", i < idx ? "bg-primary" : i === idx ? "bg-primary/40" : "bg-slate-200")} />
                ))}
              </div>
            </div>

            <QuestionStage
              className="mt-4"
              imageUrl={q.imageUrl}
              hasChoiceImages={choiceImgs}
              prompt={
                <>
                  {!isFill && <p className="whitespace-pre-line text-2xl font-bold leading-snug text-slate-800 sm:text-3xl">{q.text}</p>}
                  {(q.type === "listen_choice" || q.type === "listen_fill") && (
                    <button type="button" onClick={() => speakQuestionText(q.audioText || q.text)} className="mt-3 flex items-center gap-2 rounded-full bg-sky-100 px-5 py-2 font-display text-lg font-black text-sky-700">
                      <Volume2 className="h-5 w-5" /> Nghe câu hỏi
                    </button>
                  )}
                  {isFill && (
                    <>
                      <FillBlankPrompt text={q.text} value={value} onChange={setValue} disabled={!!feedback} />
                      {!feedback && (
                        <Button onClick={() => submit()} disabled={!value.trim() || busy} className="mt-5 rounded-full px-8">Kiểm tra</Button>
                      )}
                    </>
                  )}
                </>
              }
              choices={
                isFill ? null : (
                  <div className={choiceGridClass(choiceImgs, q.choices.length)}>
                {q.choices.map((c, i) => {
                  const right = feedback && i === feedback.correctIndex;
                  const wrong = feedback && feedback.picked === i && !feedback.correct;
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={!!feedback || busy}
                      onClick={() => submit(i)}
                      className={cn(
                        "relative flex min-h-[4.5rem] flex-col items-center justify-center gap-1 rounded-2xl px-12 py-3 text-center text-xl font-bold ring-2 transition sm:text-2xl",
                        choiceImgs && "h-full min-h-0 px-3 pb-2 pt-10",
                        right && "bg-emerald-50 text-emerald-700 ring-emerald-400",
                        wrong && "bg-rose-50 text-rose-600 ring-rose-400",
                        !feedback && "bg-white text-slate-700 shadow-[0_4px_0_0_#e2e8f0] ring-slate-200 hover:-translate-y-0.5 hover:ring-sky-300",
                        feedback && !right && !wrong && "bg-white text-slate-400 ring-slate-100"
                      )}
                    >
                      <span className={cn("absolute left-3 flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-sm font-extrabold text-slate-500", choiceImgs ? "top-2" : "top-1/2 -translate-y-1/2")}>{LETTERS[i]}</span>
                      {q.choiceImages?.[i] && <ChoiceImage src={q.choiceImages[i]} />}
                      {c}
                    </button>
                  );
                })}
                  </div>
                )
              }
            />

            {feedback && (
              <div className={cn("mt-3 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl px-5 py-3", feedback.correct ? "bg-emerald-50" : "bg-rose-50")}>
                <div className="min-w-0 flex-1">
                <p className={cn("font-display text-xl font-black", feedback.correct ? "text-emerald-700" : "text-rose-600")}>
                  {feedback.correct ? (feedback.mastered ? "Đúng rồi — câu này em đã nhớ chắc!" : `Đúng rồi! Thêm ${feedback.needMore} lần đúng nữa là nhớ chắc`) : "Chưa đúng — mình xem lại nhé"}
                </p>
                {!feedback.correct && isFill && <p className="mt-1 font-bold text-slate-700">Đáp án đúng: {feedback.correctText}</p>}
                {feedback.explanation && <p className="mt-1 font-semibold text-slate-600">Giải thích: {feedback.explanation}</p>}
                </div>
                <Button onClick={next} className="ml-auto rounded-full px-8">{idx + 1 >= questions.length ? "Xong" : "Câu tiếp theo"}</Button>
              </div>
            )}
            {error && <p className="mt-3 shrink-0 text-sm font-semibold text-red-600">{error}</p>}
          </section>
        </div>
      </div>
    );
  }

  // ===== Màn giới thiệu =====
  return (
    <div className="page">
      <PageHeader icon={RotateCcw} tone="violet" title="Ôn lại câu sai" subtitle="Ôn lại những câu em hay làm sai" />
      <div className="mt-5">
        <section className="rounded-[1.5rem] bg-white p-8 shadow-elevation-1 sm:p-10">
          {due === null ? (
            <div className="py-12"><Spinner /></div>
          ) : due === 0 ? (
            <div className="text-center">
              <OwlMascot className="mx-auto h-32 w-32" />
              <p className="mt-3 font-display text-3xl font-black text-slate-800">Em chưa có câu nào cần ôn</p>
              <p className="mt-2 text-lg text-slate-500">Các câu em làm sai sẽ hiện ở đây.</p>
              <Link to="/" className="mt-6 inline-block rounded-full bg-primary px-8 py-3 text-lg font-black text-white shadow-[0_4px_0_0_#1d4ed8]">Đi học tiếp</Link>
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
              <div className="text-center sm:px-6">
                <p className="font-display text-8xl font-black leading-none text-violet-600">{due}</p>
                <p className="mt-2 font-display text-xl font-black text-slate-800">câu em cần ôn lại</p>
              </div>
              <div>
                <p className="text-lg font-semibold text-slate-600">+2 điểm mỗi câu đúng</p>
                {error && <p className="mt-3 text-sm font-semibold text-red-600">{error}</p>}
                <Button onClick={() => start()} disabled={busy} className="mt-5 rounded-full px-10 py-3 text-lg">{busy ? "Đang chuẩn bị..." : "Bắt đầu ôn"}</Button>
              </div>
            </div>
          )}

          {summary?.byLesson?.length > 0 && (
            <div className="mt-8 border-t border-slate-100 pt-6">
              <h2 className="font-display text-xl font-black text-[#0b2340]">Phần em cần ôn nhiều nhất</h2>
              <ul className="mt-3 grid gap-2.5 md:grid-cols-2">
                {summary.byLesson.map((l) => (
                  <li key={l.lesson} className="min-w-0">
                    <button type="button" onClick={() => start(l.lesson)} disabled={busy} className="flex w-full items-center gap-3 text-left rounded-2xl bg-slate-50 px-4 py-3 transition hover:bg-slate-100">
                      <span className="min-w-0 flex-1 break-words font-bold text-slate-800 sm:truncate">{l.title}</span>
                      <span className="shrink-0 rounded-full bg-violet-100 px-3 py-1 text-sm font-extrabold text-violet-700">{l.count} câu</span>
                    </button>
                  </li>
                ))}
              </ul>
              {/* Danh sách chỉ có vài bài sai nhiều nhất: nói rõ số còn lại để cộng đúng bằng tổng */}
              {due > summary.byLesson.reduce((n, l) => n + l.count, 0) && (
                <p className="mt-3 text-center font-semibold text-slate-500">
                  Và {due - summary.byLesson.reduce((n, l) => n + l.count, 0)} câu nữa ở các bài khác
                </p>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
