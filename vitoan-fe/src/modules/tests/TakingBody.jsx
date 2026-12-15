import { ArrowLeft, ArrowRight, Volume2, Clock, HelpCircle, ThumbsUp, ThumbsDown, Flag } from "../../components/ui/icons.jsx";
import Button from "../../components/ui/Button.jsx";
import FillBlankPrompt from "../practice/FillBlankPrompt.jsx";
import { ChoiceImage } from "../practice/QuestionImage.jsx";
import QuestionStage, { choiceGridClass } from "../practice/QuestionStage.jsx";
import { speakQuestionText } from "../../lib/speech.js";
import { cn } from "../../lib/utils";
import { LETTERS, formatDuration } from "./testTakingShared.js";

export default function TakingBody({ choiceImgs, current, elapsed, flaggedIdx, flags, goNextFlag, isAnswered, isFillQuestion, isMulti, isPicked, lowTime, pickChoice, question, questionBoxRef, remaining, selected, setAnswer, setConfirmOpen, setCurrent, submitting, test, toggleFlag, total }) {
  return (
    <div className="mx-auto grid min-h-0 w-full max-w-[92rem] lg:px-8 flex-1 grid-cols-[minmax(0,1fr)] gap-4 overflow-y-auto px-4 py-3 lg:grid-cols-[1fr_270px] lg:grid-rows-[minmax(0,1fr)] lg:overflow-visible">
      {/* ===== Câu hỏi ===== */}
      <div className="flex min-h-0 flex-col">
        <div className="flex min-h-[26rem] flex-1 flex-col overflow-clip rounded-2xl bg-white shadow-elevation-1 lg:min-h-0">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 bg-primary px-4 py-3 text-white sm:px-5">
            <span className="flex items-center gap-2 whitespace-nowrap font-display text-lg font-bold">
              <HelpCircle className="h-5 w-5" /> Câu hỏi số {current + 1}
              <span className="text-sm font-semibold text-white/75">/ {total}</span>
              <button
                type="button"
                onClick={() => speakQuestionText(question.audioText || question.text)}
                aria-label="Đọc câu hỏi"
                className="ml-1 flex h-7 w-7 items-center justify-center rounded-full bg-white/20 hover:bg-white/30"
              >
                <Volume2 className="h-4 w-4" />
              </button>
            </span>
          </div>

          <div ref={questionBoxRef} className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 sm:p-5">
            {/* Gắn cờ câu phân vân để quay lại xem sau */}
            <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-400">{isFillQuestion ? "Điền đáp án vào ô trống" : isMulti ? "Chọn TẤT CẢ đáp án đúng (có thể nhiều hơn 1)" : "Chọn một đáp án đúng"}</p>
              <button
                id="flag-toggle"
                type="button"
                onClick={toggleFlag}
                aria-pressed={!!flags[question._id]}
                title="Gắn cờ câu phân vân để xem lại (phím F)"
                className={cn(
                  "flex items-center gap-2 rounded-full px-4 py-2 text-[15px] font-bold ring-2 transition active:scale-[0.96]",
                  flags[question._id] ? "bg-amber-400 text-white ring-amber-400 shadow-[0_4px_0_0_#d97706]" : "bg-white text-amber-700 ring-amber-300 hover:bg-amber-50"
                )}
              >
                <Flag className={cn("h-5 w-5", flags[question._id] && "fill-white")} />
                {flags[question._id] ? "Đã gắn cờ — bấm để bỏ" : "Phân vân? Gắn cờ"}
                <kbd className={cn("hidden rounded px-1.5 text-xs font-extrabold sm:inline", flags[question._id] ? "bg-white/25" : "bg-amber-100")}>F</kbd>
              </button>
            </div>
            <QuestionStage
              imageUrl={question.imageUrl}
              hasChoiceImages={choiceImgs}
              prompt={
                <>
                  {!isFillQuestion && <p className="whitespace-pre-line text-2xl font-semibold leading-snug text-slate-800 sm:text-3xl">{question.text}</p>}
                  {isFillQuestion && <FillBlankPrompt text={question.text} value={selected || ""} onChange={setAnswer} />}
                  {(question.type === "listen_choice" || question.type === "listen_fill") && (
                    <button
                      type="button"
                      onClick={() => speakQuestionText(question.audioText || question.text)}
                      className="mt-3 flex items-center gap-2 rounded-full bg-primary/10 px-4 py-2 text-sm font-bold text-primary hover:bg-primary/20"
                    >
                      <Volume2 className="h-4 w-4" /> Nghe lại câu hỏi
                    </button>
                  )}
                </>
              }
              choices={
                isFillQuestion ? null : (
                  <div className={choiceGridClass(choiceImgs, question.choices.length)}>
                {question.choices.map((choice, idx) => {
                  const active = isPicked(idx);
                  const tf = question.type === "true_false";
                  const TfIcon = /^đúng$/i.test(choice.trim()) ? ThumbsUp : ThumbsDown;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => pickChoice(idx)}
                      className={cn(
                        "flex items-stretch overflow-clip rounded-2xl text-left text-xl font-bold text-slate-700 ring-2 ring-slate-200 shadow-[0_4px_0_0_#e2e8f0] transition",
                        choiceImgs && "h-full min-h-0",
                        active ? "-translate-y-0.5 bg-sky-50 text-sky-700 ring-sky-400 shadow-[0_4px_0_0_#7dd3fc]" : "bg-white hover:-translate-y-0.5 hover:ring-sky-300"
                      )}
                    >
                      <span
                        className={cn(
                          "flex shrink-0 items-center justify-center", choiceImgs ? "w-12" : "w-16",
                          active ? "bg-primary text-white" : "bg-slate-100 text-slate-400"
                        )}
                      >
                        {tf ? (
                          <TfIcon className="h-5 w-5" />
                        ) : (
                          <span
                            className={cn(
                              "flex h-10 w-10 items-center justify-center border-2 text-xl font-black",
                              isMulti ? "rounded-lg" : "rounded-full",
                              active ? "border-white bg-white/20" : "border-slate-300"
                            )}
                          >
                            {LETTERS[idx]}
                          </span>
                        )}
                      </span>
                      <span className={cn("flex min-w-0 flex-1 flex-col gap-1.5 px-4 py-2", choiceImgs ? "items-center text-center" : "items-start")}>
                        {question.choiceImages?.[idx] && <ChoiceImage src={question.choiceImages[idx]} />}
                        {choice}
                      </span>
                    </button>
                  );
                })}
                  </div>
                )
              }
            />
          </div>
        </div>

        <div className="shrink-0 pt-3"><div className="flex items-center justify-between gap-3">
          <Button
            disabled={current === 0}
            onClick={() => setCurrent((c) => c - 1)}
            className="rounded-xl px-5 py-2.5 shadow-[0_3px_0_rgba(0,0,0,0.12)]"
          >
            <ArrowLeft className="h-4 w-4" /> Câu hỏi trước
          </Button>
          <Button
            disabled={current === total - 1}
            onClick={() => setCurrent((c) => c + 1)}
            className="rounded-xl px-5 py-2.5 shadow-[0_3px_0_rgba(0,0,0,0.12)]"
          >
            Câu hỏi sau <ArrowRight className="h-4 w-4" />
          </Button>
        </div></div>
      </div>

      {/* ===== Cột phải: thời gian, nộp bài, danh sách câu hỏi ===== */}
      <aside className="space-y-3 pb-3 lg:min-h-0 lg:overflow-y-auto lg:pb-0">
        <div className="hidden lg:block">
          <div
            className={cn(
              "flex items-center justify-center gap-2 rounded-2xl py-4 font-display text-3xl font-extrabold text-white shadow-elevation-1",
              lowTime ? "animate-pulse bg-red-500" : "bg-primary"
            )}
          >
            <Clock className="h-6 w-6 text-white" /> {formatDuration(remaining !== null ? remaining : elapsed)}
          </div>
          <p className="mt-1 text-center text-xs font-semibold text-slate-400">
            {remaining !== null ? "Thời gian còn lại" : "Thời gian đã làm"}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setConfirmOpen(true)}
          disabled={submitting}
          className="w-full rounded-2xl border-2 border-primary bg-white py-4 font-display text-xl font-bold uppercase text-primary shadow-[4px_4px_0_rgba(0,0,0,0.08)] transition hover:bg-primary/5 disabled:opacity-60"
        >
          {submitting ? "Đang nộp..." : "Nộp bài kiểm tra"}
        </button>

        <div className="rounded-2xl bg-white p-4 shadow-elevation-1">
          <p className="border-b border-dashed border-slate-200 pb-2 text-center font-bold text-slate-700">Danh sách câu hỏi</p>
          <div className="mt-3 grid grid-cols-5 gap-1.5 sm:grid-cols-8 lg:grid-cols-4">
            {test.questions.map((q, idx) => (
              <button
                key={q._id}
                type="button"
                onClick={() => setCurrent(idx)}
                className={cn(
                  "relative flex h-9 items-center justify-center rounded-md text-sm font-bold transition",
                  isAnswered(q) ? "bg-primary text-white" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                  idx === current && "ring-2 ring-slate-700 ring-offset-1"
                )}
              >
                {idx + 1}
                {flags[q._id] && <Flag className="absolute -right-1 -top-1 h-3.5 w-3.5 fill-amber-400 text-amber-500" />}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span className="flex items-center gap-1">
              <span className="h-3 w-3 rounded bg-primary" /> Đã làm
            </span>
            <span className="flex items-center gap-1">
              <span className="h-3 w-3 rounded border border-slate-300" /> Chưa làm
            </span>
            <span className="flex items-center gap-1">
              <Flag className="h-3 w-3 fill-amber-400 text-amber-500" /> Gắn cờ
            </span>
          </div>
        </div>
        {/* Danh sách câu đã gắn cờ */}
        <div className={cn("rounded-2xl p-4 shadow-elevation-1", flaggedIdx.length > 0 ? "bg-amber-50 ring-2 ring-amber-200" : "bg-white")}>
          <p className="flex items-center gap-1.5 font-bold text-slate-700">
            <Flag className={cn("h-5 w-5", flaggedIdx.length > 0 ? "fill-amber-400 text-amber-500" : "text-slate-400")} /> Câu phân vân ({flaggedIdx.length})
          </p>
          {flaggedIdx.length === 0 ? (
            <p className="mt-1.5 text-sm font-semibold text-slate-400">Chưa có câu nào.</p>
          ) : (
            <>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {flaggedIdx.map((i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setCurrent(i)}
                    className={cn("flex h-9 min-w-[2.25rem] items-center justify-center rounded-lg bg-white px-2 text-sm font-extrabold text-amber-700 ring-1 ring-amber-300 hover:bg-amber-100", i === current && "ring-2 ring-amber-500")}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
              <button type="button" onClick={goNextFlag} className="mt-3 w-full rounded-xl bg-amber-400 py-2 text-sm font-extrabold text-white shadow-[0_3px_0_0_#d97706] transition hover:brightness-105 active:translate-y-0.5">
                Đến câu gắn cờ kế tiếp
              </button>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
