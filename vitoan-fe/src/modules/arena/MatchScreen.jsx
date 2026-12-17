import { ChoiceImage } from "../practice/QuestionImage.jsx";
import QuestionStage, { choiceGridClass } from "../practice/QuestionStage.jsx";
import { Flame, Target, ChevronLeft } from "../../components/ui/icons.jsx";
import OwlMascot from "../../components/illustrations/OwlMascot.jsx";
import { speakQuestionText } from "../../lib/speech.js";
import { cn } from "../../lib/utils";
import { Img3D } from "../../lib/icons3d.jsx";
import { LETTERS } from "./arenaUi.jsx";
import { TimerRing } from "./Board.jsx";

export default function MatchScreen({ busy, choiceImgs, combo, error, feedback, hidden, idx, isFifty, lifeUsed, marks, picked, q, quitRun, remaining, run, score, secondsPerQuestion, subjectName, submitAnswer, useFifty }) {
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-gradient-to-b from-sky-50 to-violet-50">
      <div className="mx-auto flex min-h-0 w-full max-w-[92rem] flex-1 flex-col p-3 sm:p-4 lg:px-8">
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-[1.5rem] bg-white p-4 shadow-elevation-2 sm:p-6">
          {/* HUD */}
          <div className="-order-2 flex flex-wrap items-center gap-4">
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
                      "h-2.5 flex-1 rounded-full transition-colors",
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

          {/* Câu hỏi */}
          <QuestionStage
            className="mt-4"
            compact
            imageUrl={q.imageUrl}
            hasChoiceImages={choiceImgs}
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
              <div className={choiceGridClass(choiceImgs, q.choices.length)}>
            {q.choices.map((c, i) => {
              if (hidden.includes(i)) return <div key={i} className="min-h-[3.25rem] sm:min-h-[4.5rem] rounded-2xl bg-slate-50 ring-2 ring-dashed ring-slate-200" />;
              const showRight = feedback && i === feedback.correctIndex;
              const showWrong = feedback && picked === i && !feedback.correct;
              return (
                <button
                  key={i}
                  type="button"
                  disabled={!!feedback}
                  onClick={() => submitAnswer(i)}
                  className={cn(
                    "relative flex min-h-[3.25rem] flex-col items-center justify-center gap-1 rounded-2xl px-12 py-2 text-center text-xl font-bold ring-2 transition sm:min-h-[4.5rem] sm:py-3 sm:text-2xl",
                    choiceImgs && "h-full min-h-0 px-2 pb-1 pt-8 text-base leading-tight sm:px-3 sm:pb-2 sm:pt-10 sm:text-2xl",
                    showRight && "bg-emerald-50 text-emerald-700 ring-emerald-400",
                    showWrong && "bg-rose-50 text-rose-600 ring-rose-400",
                    !feedback && "bg-white text-slate-700 shadow-[0_4px_0_0_#e2e8f0] ring-slate-200 hover:-translate-y-0.5 hover:ring-sky-300 active:translate-y-0.5",
                    feedback && !showRight && !showWrong && "bg-white text-slate-400 ring-slate-100"
                  )}
                >
                  <span className={cn("absolute left-3 flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-sm font-extrabold text-slate-500", choiceImgs ? "top-2" : "top-1/2 -translate-y-1/2")}>{LETTERS[i]}</span>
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
          <div className="-order-1 mt-2 h-14 shrink-0 sm:order-none sm:mt-3 sm:h-auto sm:min-h-[3.5rem]">
            {!feedback && !error && (
              <p className="flex h-full items-center rounded-2xl bg-violet-50 px-3 text-sm font-bold text-violet-700 sm:hidden">Chọn đáp án đúng, nhanh tay nhé!</p>
            )}
            {feedback && (
              <div className={cn("flex h-full items-center gap-3 overflow-hidden rounded-2xl px-3 py-1 sm:px-4 sm:py-3", feedback.correct ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700")}>
                <OwlMascot className="hidden h-10 w-10 shrink-0 sm:block" animated={false} covering={!feedback.correct} />
                <div className="min-w-0">
                  <p className="font-display text-sm font-black leading-tight sm:text-lg">
                    {picked === -1 ? "Hết giờ rồi!" : feedback.correct ? (feedback.combo >= 3 ? `Đúng ${feedback.combo} câu liên tiếp!` : "Chính xác!") : "Chưa đúng rồi"}
                  </p>
                  {!feedback.correct && feedback.explanation && <p className="line-clamp-2 text-xs font-semibold leading-tight sm:line-clamp-none sm:text-sm">Giải thích: {feedback.explanation}</p>}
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
