import { CheckCircle2 } from "lucide-react";
import { cn } from "../../../lib/utils";

export const EMPTY_FORM = {
  title: "",
  testType: "topic",
  subject: "",
  grade: "",
  chapter: "",
  semester: 1,
  level: "medium",
  timeLimitSeconds: 0,
  questions: [],
};

export const inputClass =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus:border-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20";

export const filterSelectClass =
  "w-auto rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:border-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20";

export const TEST_TYPE_LABEL = { topic: "Theo chủ đề", midterm: "Giữa kỳ", final: "Cuối kỳ" };

export const LEVEL_LABEL = { easy: "Dễ", medium: "Trung bình", hard: "Khó" };

export const FILL = ["fill_blank", "listen_fill"];

export const TYPE_TAG = {
  multiple_choice: "Chọn 1 đáp án",
  multi_choice: "Chọn nhiều đáp án",
  true_false: "Đúng / Sai",
  fill_blank: "Điền chỗ trống",
  listen_choice: "Nghe & chọn",
  listen_fill: "Nghe & điền",
};

export function QuestionDetail({ q }) {
  const right = (i) => (q.type === "multi_choice" ? (q.correctIndexes || []).includes(i) : i === q.correctIndex);
  return (
    <div className="ml-6 mt-1 rounded-xl bg-slate-50 p-3 text-sm ring-1 ring-slate-100">
      <p className="text-xs font-bold text-slate-400">
        {TYPE_TAG[q.type] || "Trắc nghiệm"} · độ khó: {LEVEL_LABEL[q.difficulty] || "—"}
      </p>
      {q.imageUrl && <img src={q.imageUrl} alt="" className="mt-2 max-h-32 rounded-lg" />}
      {FILL.includes(q.type) ? (
        <p className="mt-1.5 font-bold text-primary">Đáp án đúng: {q.correctText}</p>
      ) : (
        <ul className="mt-1.5 grid gap-1 sm:grid-cols-2">
          {(q.choices || []).map((c, i) => (
            <li key={i} className={cn("flex items-center gap-1.5 rounded-lg px-2 py-1", right(i) ? "bg-primary/10 font-bold text-primary" : "bg-white text-slate-600")}>
              {right(i) ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <span className="w-4 shrink-0 text-center text-slate-400">{"ABCD"[i]}</span>}
              {c}
            </li>
          ))}
        </ul>
      )}
      {q.explanation && <p className="mt-1.5 text-slate-500">💡 {q.explanation}</p>}
    </div>
  );
}
