import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, MessageSquareQuote, PenLine, ChevronRight } from "../../components/ui/icons.jsx";
import { attemptService } from "../../api/services";
import Spinner from "../../components/ui/Spinner.jsx";
import { cn } from "../../lib/utils";

function WrongBar({ percent }) {
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
      <div
        className={cn("h-full rounded-full", percent >= 50 ? "bg-red-400" : percent >= 30 ? "bg-amber-400" : "bg-green-500")}
        style={{ width: `${Math.max(percent, 3)}%` }}
      />
    </div>
  );
}

// Việc nên làm tiếp theo do hệ thống chọn: ôn bài còn nhiều câu chưa nhớ nhất, làm kiểm tra, hoặc bắt đầu học.
function ActionLink({ action }) {
  const cls = "mt-3 inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 font-display font-extrabold text-white shadow-[0_4px_0_0_#1d4ed8] transition hover:-translate-y-0.5";
  const body = (
    <>
      {action.label} <ChevronRight className="h-4 w-4" />
    </>
  );
  return action.type === "review" ? (
    <Link to="/on-lai-cau-sai" state={{ lesson: action.lesson }} className={cls}>
      {body}
    </Link>
  ) : (
    <Link to={action.to} className={cls}>
      {body}
    </Link>
  );
}

// Môn đang xem do trang Thống kê chọn (cả trang cùng một bộ lọc).
export default function WeakKnowledgeSection({ subject = "" }) {
  const subjectFilter = subject;
  const [weak, setWeak] = useState(null);
  const [showAll, setShowAll] = useState(false); // nhận xét dài: hiện 3 ý đầu

  useEffect(() => {
    let cancelled = false;
    setWeak(null);
    attemptService
      .weakKnowledge({ subject: subjectFilter || undefined })
      .then((res) => !cancelled && setWeak(res.data))
      .catch(() => !cancelled && setWeak({ remarks: [], lessons: [], chapters: [], frequentWrongQuestions: [], totalAnswered: 0 }));
    return () => {
      cancelled = true;
    };
  }, [subjectFilter]);

  const weakLessons = weak?.lessons?.filter((g) => g.wrong > 0) || [];

  return (
    <div className="mt-6">
      <h2 className="section-title">
        <AlertTriangle className="h-6 w-6 text-amber-500" /> Kiến thức cần ôn
      </h2>

      {!weak ? (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      ) : (
        <div className="mt-3 space-y-4">
          <div className="rounded-2xl bg-white p-5 shadow-elevation-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 font-display font-bold text-slate-800">
                <MessageSquareQuote className="h-5 w-5 text-secondary" /> Nhận xét của ViToan
              </p>
            </div>
            <ul className="mt-2 space-y-1.5">
              {weak.remarks.slice(0, showAll ? undefined : 3).map((r, i) => (
                <li key={i} className="flex items-start gap-2 text-body text-slate-700">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-secondary" /> {r}
                </li>
              ))}
            </ul>
            {weak.remarks.length > 3 && (
              <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 text-sm font-extrabold text-secondary hover:underline">
                {showAll ? "Thu gọn" : "Xem thêm"}
              </button>
            )}
            {weak.action && <ActionLink action={weak.action} />}
          </div>

          {weakLessons.length > 0 && (
            <div className="rounded-2xl bg-white p-5 shadow-elevation-1">
              <p className="font-display font-bold text-slate-800">Bài còn nhiều câu cần ôn</p>
              <div className="mt-3 space-y-3">
                {weakLessons.slice(0, 5).map((g) => (
                  <div key={g.lesson} className="flex flex-wrap items-center gap-3 sm:flex-nowrap">
                    <div className="min-w-0 flex-1 basis-full sm:basis-auto">
                      <p className="max-sm:break-words sm:truncate font-bold text-slate-800">{g.title}</p>
                      <p className="max-sm:break-words sm:truncate text-xs text-slate-400">
                        {[g.subject?.name, g.grade?.name, g.chapter?.title].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <div className="w-36">
                      <WrongBar percent={g.wrongPercent} />
                      <p className="mt-0.5 text-xs font-semibold text-slate-500">
                        Còn {g.wrong}/{g.total} câu
                      </p>
                    </div>
                    <Link
                      to="/on-lai-cau-sai"
                      state={{ lesson: g.lesson }}
                      className="flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-3 py-1.5 text-sm font-bold text-primary hover:bg-primary/20"
                    >
                      <PenLine className="h-3.5 w-3.5" /> Ôn lại
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
