import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, MessageSquareQuote, PenLine } from "../../components/ui/icons.jsx";
import { attemptService, subjectService } from "../../api/services";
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

export default function WeakKnowledgeSection() {
  const [subjects, setSubjects] = useState([]);
  const [subjectFilter, setSubjectFilter] = useState("");
  const [weak, setWeak] = useState(null);
  const [showAll, setShowAll] = useState(false); // nhận xét dài: hiện 3 ý đầu

  useEffect(() => {
    subjectService
      .list()
      .then((res) => setSubjects(res.data))
      .catch(() => {});
  }, []);

  const [ai, setAi] = useState({ status: "loading", lines: [] });

  useEffect(() => {
    let cancelled = false;
    setWeak(null);
    setAi({ status: "loading", lines: [] });
    attemptService
      .weakKnowledge({ subject: subjectFilter || undefined })
      .then((res) => {
        if (cancelled) return;
        setWeak(res.data);
        // Chưa làm câu nào thì không cần AI.
        if (!res.data.totalAnswered) return setAi({ status: "error", lines: [] });
        attemptService
          .weakReview({ subject: subjectFilter || undefined })
          .then((r) => {
            if (cancelled) return;
            const lines = String(r.data?.review || "")
              .split("\n")
              .map((l) => l.replace(/^\s*[-•*]\s*/, "").trim())
              .filter(Boolean);
            setAi(lines.length ? { status: "ok", lines } : { status: "error", lines: [] });
          })
          // AI hết lượt/lỗi mạng → dùng nhận xét tự động có sẵn.
          .catch(() => !cancelled && setAi({ status: "error", lines: [] }));
      })
      .catch(() => {
        if (cancelled) return;
        setWeak({ remarks: [], lessons: [], chapters: [], frequentWrongQuestions: [], totalAnswered: 0 });
        setAi({ status: "error", lines: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [subjectFilter]);

  const weakLessons = weak?.lessons?.filter((g) => g.wrong > 0) || [];

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">
          <AlertTriangle className="h-6 w-6 text-amber-500" /> Kiến thức em hay sai
        </h2>
        <div className="flex flex-wrap gap-2">
          {[{ _id: "", name: "Tất cả môn" }, ...subjects].map((s) => (
            <button
              key={s._id}
              type="button"
              onClick={() => setSubjectFilter(s._id)}
              className={cn("pill", subjectFilter === s._id && "pill-active")}
            >
              {s.name}
            </button>
          ))}
        </div>
      </div>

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
                {ai.status === "ok" && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-extrabold text-violet-700">AI đã đọc thống kê của em</span>}
              </p>
              {weak.totalAnswered > 0 && (
                <p className="text-sm text-slate-500">
                  Đã làm <b>{weak.totalAnswered}</b> câu · sai <b className="text-red-500">{weak.totalWrong}</b> · đúng{" "}
                  <b className="text-primary">{weak.correctPercent}%</b>
                </p>
              )}
            </div>
            {ai.status === "loading" && weak.totalAnswered > 0 && (
              <div className="mt-3 flex items-center gap-2 text-sm font-semibold text-violet-600">
                <Spinner className="h-4 w-4 border-2" /> AI đang đọc thống kê bài làm của em…
              </div>
            )}
            <ul className="mt-2 space-y-1.5">
              {(ai.status === "ok" ? ai.lines : ai.status === "loading" && weak.totalAnswered > 0 ? [] : weak.remarks).slice(0, showAll ? undefined : 3).map((r, i) => (
                <li key={i} className="flex items-start gap-2 text-body text-slate-700">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-secondary" /> {r}
                </li>
              ))}
            </ul>
            {(ai.status === "ok" ? ai.lines : weak.remarks).length > 3 && (
              <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 text-sm font-extrabold text-secondary hover:underline">
                {showAll ? "Thu gọn" : "Xem thêm"}
              </button>
            )}
          </div>

          {weakLessons.length > 0 && (
            <div className="rounded-2xl bg-white p-5 shadow-elevation-1">
              <p className="font-display font-bold text-slate-800">Bài em sai nhiều nhất</p>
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
                        Sai {g.wrong}/{g.total} ({g.wrongPercent}%)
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
