import QuestionImage from "./QuestionImage.jsx";
import { cn } from "../../lib/utils";

export default function QuestionStage({ imageUrl, hasChoiceImages, prompt, choices, className }) {
  if (imageUrl && !hasChoiceImages) {
    return (
      <div className={cn("flex min-h-0 flex-1 flex-col gap-3 lg:flex-row lg:gap-6", className)}>
        <div className="relative min-h-[12rem] flex-1 rounded-2xl bg-slate-50 ring-1 ring-slate-100 lg:min-h-0 lg:basis-1/2">
          <QuestionImage src={imageUrl} />
        </div>
        <div className="flex shrink-0 flex-col justify-center gap-4 lg:min-h-0 lg:flex-1 lg:basis-1/2">
          <div className="shrink-0">{prompt}</div>
          {choices && <div className="shrink-0">{choices}</div>}
        </div>
      </div>
    );
  }
  if (hasChoiceImages) {
    return (
      <div className={cn("flex min-h-0 flex-1 flex-col gap-3", className)}>
        <div className="shrink-0">{prompt}</div>
        {imageUrl && (
          <div className="relative min-h-[8rem] flex-1 rounded-2xl bg-slate-50 ring-1 ring-slate-100">
            <QuestionImage src={imageUrl} />
          </div>
        )}
        <div className={cn("flex min-h-[15rem] flex-col", imageUrl ? "flex-[1.4]" : "flex-1")}>{choices}</div>
      </div>
    );
  }
  return (
    <div className={cn("flex min-h-0 flex-1 flex-col justify-center gap-5", className)}>
      <div className="shrink-0">{prompt}</div>
      {choices && <div className="shrink-0">{choices}</div>}
    </div>
  );
}

export function choiceGridClass(hasImages, count = 4) {
  if (hasImages) return cn("grid h-full min-h-0 auto-rows-fr gap-3", count <= 2 ? "grid-cols-2" : "grid-cols-2 lg:grid-cols-4");
  return "grid grid-cols-1 gap-3 sm:grid-cols-2";
}

export const hasChoiceImages = (q) => !!q && Array.isArray(q.choiceImages) && q.choiceImages.some(Boolean);
