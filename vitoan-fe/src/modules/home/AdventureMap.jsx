import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { chapterService, lessonService, attemptService } from "../../api/services";
import Spinner from "../../components/ui/Spinner.jsx";
import { cn } from "../../lib/utils";
import { Img3D } from "../../lib/icons3d.jsx";
import OwlMascot from "../../components/illustrations/OwlMascot.jsx";
import { currentSemester, SEMESTER_RANGE } from "../../lib/semester.js";
import LoadError from "../../components/ui/LoadError.jsx";
import { CARD, NAVY } from "./homeUi.jsx";

export const SUBJECT_UI = {
  toan: { icon: "numbers", grad: "from-sky-400 to-blue-500", soft: "bg-sky-50", ring: "ring-sky-200", text: "text-sky-600" },
  "tieng-viet": { icon: "letters", grad: "from-amber-400 to-orange-500", soft: "bg-orange-50", ring: "ring-orange-200", text: "text-orange-600" },
};

// ---------- 4. Bản đồ phiêu lưu ----------
export const MAP_X = [50, 76, 50, 24];

export const MAP_X_NARROW = [18, 30];

export const ROW_H = 92;

// true khi màn hẹp (< 640px) — bản đồ đổi cách xếp để nhãn không tràn
export function useIsNarrow() {
  const query = "(max-width: 639px)";
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return narrow;
}

export const MAP_TOP = 96;

// chừa chỗ cho cú đứng trên trạm đầu

export function AdventureMap({ user, subjects: rawSubjects, onCurrent }) {
  const subjects = useMemo(() => [...rawSubjects].sort((a, b) => (a.slug === "toan" ? -1 : b.slug === "toan" ? 1 : 0)), [rawSubjects]);
  const [subjectSlug, setSubjectSlug] = useState(subjects[0]?.slug || "toan");
  const [data, setData] = useState(null);
  const [semester, setSemester] = useState(null);
  const [mapFail, setMapFail] = useState(false);
  const narrow = useIsNarrow();
  const subject = subjects.find((s) => s.slug === subjectSlug);

  useEffect(() => {
    if (!subject) return undefined;
    let cancelled = false;
    setData(null);
    setMapFail(false);
    Promise.all([
      chapterService.list({ grade: user.grade._id, subject: subject._id }),
      lessonService.list({ grade: user.grade._id, subject: subject._id }),
      attemptService.completedLessons().catch(() => ({ data: [] })),
    ])
      .then(([chRes, lsRes, doneRes]) => {
        if (cancelled) return;
        const done = new Set(doneRes.data);
        const nodes = chRes.data.map((c) => {
          const lessons = lsRes.data.filter((l) => (l.chapter?._id || l.chapter) === c._id);
          const completed = lessons.filter((l) => done.has(l._id)).length;
          return { ...c, total: lessons.length || c.lessonCount || 0, completed };
        });
        setData(nodes);
        // báo lên trang chủ chủ đề đang học dở để thẻ "Học tiếp" gợi ý đúng chỗ
        const next = nodes.find((n) => n.total > 0 && n.completed < n.total);
        if (next) onCurrent?.({ title: next.title, subject: subject.name, completed: next.completed, total: next.total, to: `/lop/${user.grade.slug}/${subject.slug}?chu-de=${next._id}` });
        const now = currentSemester();
        const cur = nodes.find((n) => n.completed < n.total);
        setSemester(nodes.some((n) => (n.semester || 1) === now) ? now : (cur || nodes[0])?.semester || 1);
      })
      .catch(() => !cancelled && setMapFail(true));
    return () => {
      cancelled = true;
    };
  }, [subject, user.grade._id]);

  const ui = SUBJECT_UI[subjectSlug] || SUBJECT_UI.toan;
  const semesters = [...new Set((data || []).map((n) => n.semester || 1))].sort();
  const all = data || [];
  const globalCurrent = all.findIndex((n) => n.completed < n.total);
  const nodes = all.map((n, idx) => ({ ...n, idx })).filter((n) => (n.semester || 1) === semester);
  const xs = narrow ? MAP_X_NARROW : MAP_X;
  const pts = nodes.map((_, i) => [xs[i % xs.length], i * ROW_H + MAP_TOP]);
  const mapH = nodes.length * ROW_H + MAP_TOP - 40;
  const pathD = pts.reduce((d, [x, y], i) => {
    if (i === 0) return `M ${x} ${y}`;
    const [px, py] = pts[i - 1];
    const my = (py + y) / 2;
    return `${d} C ${px} ${my}, ${x} ${my}, ${x} ${y}`;
  }, "");

  return (
    <section className={cn(CARD, "p-5 sm:p-6")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-xl font-black" style={{ color: NAVY }}>
          <Img3D name="flag" className="h-8 w-8" /> Bản đồ phiêu lưu {user.grade.name}
        </h2>
        <div className="flex rounded-full bg-slate-100 p-1">
          {subjects.map((s) => (
            <button
              key={s._id}
              type="button"
              onClick={() => setSubjectSlug(s.slug)}
              className={cn("rounded-full px-4 py-1.5 text-sm font-extrabold transition", s.slug === subjectSlug ? cn("bg-gradient-to-r text-white shadow", (SUBJECT_UI[s.slug] || SUBJECT_UI.toan).grad) : "text-slate-500 hover:text-slate-800")}
            >
              {s.name}
            </button>
          ))}
        </div>
      </div>

      {mapFail ? (
        <LoadError compact />
      ) : !data ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : data.length === 0 ? (
        <p className="py-10 text-center font-semibold text-slate-400">Chưa có chủ đề cho môn này.</p>
      ) : (
        <>
        {semesters.length > 1 && (
          <div className="mt-4 flex gap-2">
            {semesters.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSemester(s)}
                className={cn("rounded-full px-4 py-1.5 text-sm font-extrabold transition", s === semester ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-500 hover:text-slate-800")}
              >
                Học kỳ {s} <span className="text-xs font-bold opacity-70">({SEMESTER_RANGE[s]}{currentSemester() === s ? " · hiện tại" : ""})</span>
              </button>
            ))}
          </div>
        )}
        <div className={cn("relative mt-4 overflow-clip rounded-[1.5rem] px-2", ui.soft)} style={{ height: mapH }}>
          {/* đường đi chấm nối các trạm */}
          <svg aria-hidden className="absolute inset-0 h-full w-full" viewBox={`0 0 100 ${mapH}`} preserveAspectRatio="none">
            <path d={pathD} fill="none" stroke="#cbd5e1" strokeDasharray="2.5 2.5" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 5 }} />
          </svg>
          {nodes.map((n, i) => {
            const [x, y] = pts[i];
            const isDone = n.total > 0 && n.completed >= n.total;
            const isCurrent = n.idx === globalCurrent;
            const labelLeft = !narrow && x > 50; // nhãn nằm phía đối diện để không tràn
            return (
              <div key={n._id}>
                <Link
                  to={`/lop/${user.grade.slug}/${subjectSlug}?chu-de=${n._id}`}
                  className="group absolute -translate-x-1/2 -translate-y-1/2"
                  style={{ left: `${x}%`, top: y }}
                  title={n.title}
                >
                  {isCurrent && (
                    <span className="absolute -top-16 left-1/2 flex -translate-x-1/2 flex-col items-center">
                      <span className="whitespace-nowrap rounded-full bg-white px-3 py-1 text-xs font-extrabold text-primary shadow">Học tiếp nè!</span>
                      <OwlMascot className="-mt-1 h-12 w-12" />
                    </span>
                  )}
                  <span
                    className={cn(
                      "relative flex items-center justify-center rounded-full font-display font-black transition group-hover:scale-110",
                      isCurrent ? "h-20 w-20 text-3xl text-white" : "h-16 w-16 text-2xl",
                      isDone && "bg-gradient-to-b from-lime-400 to-green-500 text-white shadow-[0_6px_0_0_#15803d]",
                      isCurrent && cn("bg-gradient-to-b shadow-[0_6px_0_0_rgba(11,35,64,0.35)] ring-8", ui.grad, ui.ring),
                      !isDone && !isCurrent && "bg-white text-slate-400 shadow-[0_6px_0_0_#cbd5e1]"
                    )}
                  >
                    {isCurrent && <span className="absolute inset-0 animate-ping rounded-full bg-white/30" />}
                    {isDone ? <Img3D name="check" className="h-9 w-9" /> : i + 1}
                  </span>
                  <span
                    className={cn(
                      "absolute top-1/2 w-36 -translate-y-1/2 rounded-2xl bg-white px-3 py-2 text-left shadow-md sm:w-52",
                      labelLeft ? "right-full mr-4" : "left-full ml-4"
                    )}
                  >
                    <span className="line-clamp-2 text-sm font-extrabold leading-snug" style={{ color: NAVY }}>
                      {n.title}
                    </span>
                    <span className="mt-1 flex items-center gap-2">
                      <span className="h-1.5 flex-1 overflow-clip rounded-full bg-slate-100">
                        <span className={cn("block h-full rounded-full", isDone ? "bg-green-500" : "bg-amber-400")} style={{ width: `${n.total ? (n.completed / n.total) * 100 : 0}%` }} />
                      </span>
                      <span className="text-xs font-bold text-slate-400">
                        {n.completed}/{n.total}
                      </span>
                    </span>
                  </span>
                </Link>
              </div>
            );
          })}
        </div>
        </>
      )}
    </section>
  );
}
