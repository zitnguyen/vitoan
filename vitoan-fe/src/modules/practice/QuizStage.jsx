import { Volume2, Sparkles, ThumbsUp, ThumbsDown, Ear, CheckCircle2, XCircle } from "../../components/ui/icons.jsx";
import FillBlankPrompt from "./FillBlankPrompt.jsx";
import { ChoiceImage } from "./QuestionImage.jsx";
import QuestionStage, { choiceGridClass } from "./QuestionStage.jsx";
import OwlMascot from "../../components/illustrations/OwlMascot.jsx";
import { speak, speakQuestionText } from "../../lib/speech.js";
import { cn } from "../../lib/utils";

export default function QuizStage({ answeredCount, choiceImgs, current, currentResult, handleGetHint, hintError, hintLoading, hints, isFillQuestion, isLocked, isMulti, isPicked, letters, question, questionBoxRef, questions, selectChoice, selected, setTextAnswer }) {
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <button
        type="button"
        onClick={handleGetHint}
        disabled={hintLoading}
        aria-label={hintLoading ? "AI đang nghĩ gợi ý..." : "Xin gợi ý từ AI"}
        title="Gợi ý AI"
        className="absolute -right-3 -top-5 hidden sm:flex sm:-right-5 h-14 w-14 items-center justify-center rounded-full bg-violet-100 shadow-elevation-2 ring-4 ring-white transition hover:bg-violet-200 disabled:opacity-70"
      >
        <OwlMascot className="h-12 w-12" animated shake={hintLoading} />
        <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-violet-500 px-2 py-0.5 text-xs font-black leading-none text-white shadow">
          Gợi ý
        </span>
      </button>
      <div ref={questionBoxRef} className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-3xl bg-white p-4 shadow-elevation-2 sm:p-6">

      <div className="flex items-center justify-between gap-2 sm:pr-12">
        <span className="flex items-center gap-2 whitespace-nowrap">
          <span className="font-display text-lg font-bold text-slate-800">Câu hỏi số {current + 1}</span>
          <button
            type="button"
            onClick={() => speak(question.audioText || question.text)}
            aria-label="Đọc câu hỏi"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-primary/10 hover:text-primary"
          >
            <Volume2 className="h-4 w-4" />
          </button>
        </span>
        <span className="flex items-center gap-2 whitespace-nowrap">
          <span className="text-caption font-semibold text-slate-400">
            {answeredCount}/{questions.length}<span className="hidden sm:inline"> đã trả lời</span>
          </span>
          {/* Điện thoại: nút gợi ý nằm trong dòng tiêu đề để không đè lên thẻ câu hỏi */}
          <button
            type="button"
            onClick={handleGetHint}
            disabled={hintLoading}
            aria-label={hintLoading ? "AI đang nghĩ gợi ý..." : "Xin gợi ý từ AI"}
            className="flex items-center gap-1 rounded-full bg-violet-100 py-0.5 pl-1 pr-2.5 text-xs font-black text-violet-700 disabled:opacity-70 sm:hidden"
          >
            <OwlMascot className="h-7 w-7" animated shake={hintLoading} />
            Gợi ý
          </button>
        </span>
      </div>

      {(hints[question._id] || hintError) && (
        <div className="mt-3 flex items-start gap-2 rounded-xl bg-violet-50 px-3.5 py-2.5 text-body text-violet-700 ring-1 ring-violet-100">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{hints[question._id] || hintError}</p>
        </div>
      )}

      <QuestionStage
        className="mt-3"
        imageUrl={question.imageUrl}
        hasChoiceImages={choiceImgs}
        prompt={
          <>
            {!isFillQuestion && <p className="whitespace-pre-line text-2xl font-semibold leading-snug text-slate-800 sm:text-3xl">{question.text}</p>}
            {isMulti && <p className="mt-2 inline-block rounded-full bg-violet-100 px-3 py-1 text-sm font-bold text-violet-700">Chọn tất cả đáp án đúng (có thể nhiều hơn 1)</p>}
            {(question.type === "listen_choice" || question.type === "listen_fill") && (
              <button
                type="button"
                onClick={() => speakQuestionText(question.audioText || question.text)}
                className="mt-3 flex items-center gap-2 rounded-full bg-secondary/10 px-4 py-2 text-sm font-bold text-secondary hover:bg-secondary/20"
              >
                <Ear className="h-4 w-4" /> Nghe lại câu hỏi
              </button>
            )}
            {isFillQuestion && <FillBlankPrompt text={question.text} value={selected || ""} onChange={setTextAnswer} disabled={isLocked} />}
          </>
        }
        choices={
          isFillQuestion ? null : question.type === "true_false" ? (
        <div className="grid grid-cols-2 gap-3">
          {question.choices.map((choice, idx) => {
            const isTrueOption = /^đúng$/i.test(choice.trim());
            const isCorrectChoice = isLocked && idx === currentResult.correctIndex;
            const isWrongPick = isLocked && idx === selected && !currentResult.correct;
            return (
              <button
                key={idx}
                type="button"
                disabled={isLocked}
                onClick={() => selectChoice(idx)}
                className={cn(
                  "flex flex-col items-center gap-1.5 rounded-2xl px-4 py-4 font-bold ring-2 transition",
                  isCorrectChoice && "border-primary bg-primary/10 text-primary",
                  isWrongPick && "border-red-400 bg-red-50 text-red-600",
                  !isLocked &&
                    (selected === idx
                      ? isTrueOption
                        ? "border-green-500 bg-green-50 text-green-700"
                        : "border-red-500 bg-red-50 text-red-700"
                      : "bg-white text-slate-700 ring-slate-200 shadow-[0_4px_0_0_#e2e8f0] hover:-translate-y-0.5 hover:ring-sky-300")
                )}
              >
                {isTrueOption ? <ThumbsUp className="h-8 w-8" /> : <ThumbsDown className="h-8 w-8" />}
                {choice}
              </button>
            );
          })}
        </div>
          ) : (
        <div className={choiceGridClass(choiceImgs, question.choices.length)}>
          {question.choices.map((choice, idx) => {
            const isCorrectChoice = isLocked && (isMulti ? (currentResult.correctIndexes || []).includes(idx) : idx === currentResult.correctIndex);
            const isWrongPick = isLocked && isPicked(idx) && !isCorrectChoice;
            return (
              <div key={idx} className={cn("relative", choiceImgs && "min-h-0")}>
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => selectChoice(idx)}
                  className={cn(
                    "flex min-h-[5rem] w-full flex-col items-center justify-center gap-1 rounded-2xl px-14 py-3 text-center font-display text-2xl font-extrabold ring-2 transition sm:min-h-[5.5rem] sm:text-3xl",
                    choiceImgs && "h-full px-3 pb-2 pt-11",
                    isCorrectChoice && "border-primary bg-primary/10 text-primary",
                    isWrongPick && "border-red-400 bg-red-50 text-red-600",
                    !isLocked &&
                      (isPicked(idx)
                        ? "-translate-y-0.5 bg-sky-50 text-sky-700 ring-sky-400 shadow-[0_4px_0_0_#7dd3fc]"
                        : "bg-white text-slate-700 ring-slate-200 shadow-[0_4px_0_0_#e2e8f0] hover:-translate-y-0.5 hover:ring-sky-300")
                  )}
                >
                  <span
                    className={cn(
                      "absolute left-3 top-3 flex h-10 w-10 items-center justify-center text-lg font-black",
                      isMulti ? "rounded-lg" : "rounded-full",
                      isPicked(idx) ? "bg-sky-500 text-white" : "bg-slate-100 text-slate-500"
                    )}
                  >
                    {letters[idx]}
                  </span>
                  {(isCorrectChoice || isWrongPick) && (
                    <span className="absolute right-2 top-2">
                      {isCorrectChoice ? (
                        <CheckCircle2 className="h-4 w-4 text-primary" />
                      ) : (
                        <XCircle className="h-4 w-4 text-red-500" />
                      )}
                    </span>
                  )}
                  {question.choiceImages?.[idx] && <ChoiceImage src={question.choiceImages[idx]} />}
                  {choice}
                </button>
                {!isLocked && (
                  <button
                    type="button"
                    onClick={() => speak(choice)}
                    aria-label={`Đọc đáp án ${letters[idx]}`}
                    className="absolute bottom-1.5 right-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-slate-400 transition hover:bg-primary/10 hover:text-primary"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
          )
        }
      />
      </div>
    </div>
  );
}
