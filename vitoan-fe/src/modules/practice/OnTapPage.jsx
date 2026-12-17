import { useEffect, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { BookOpen, RotateCcw, BarChart3, ChevronLeft, ChevronRight } from "../../components/ui/icons.jsx";
import { subjectService, reviewSessionService } from "../../api/services";
import { useAuth } from "../../context/AuthContext.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import OwlMascot from "../../components/illustrations/OwlMascot.jsx";
import { Img3D } from "../../lib/icons3d.jsx";
import LoadError from "../../components/ui/LoadError.jsx";
import Tabs from "../../components/ui/Tabs.jsx";
import { cn } from "../../lib/utils";

const SUBJECT_STYLES = {
  toan: { bg: "bg-sky-50", icon: "abacus", sub: "Số, hình, đo lường" },
  "tieng-viet": { bg: "bg-amber-50", icon: "openBook", sub: "Chính tả, từ và câu, đọc hiểu" },
};
const ROW_H = 72; // chiều cao tối thiểu một hàng bài (px)
const ROW_GAP = 12;
const BOTTOM_PAD = 52; // đáy khung (24) + lề dưới của trang (20) + chừa 8

// Ôn tập = làm lại đúng những gì em còn yếu; học bài mới thì ở trang "Học bài".
export default function OnTapPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null); // { subjects, due, mastered, byLesson }
  const [pageIdx, setPageIdx] = useState(0);
  const [subjectSel, setSubjectSel] = useState(""); // môn đang xem; "" = tự chọn môn còn nhiều câu cần ôn hơn
  const [pageSize, setPageSize] = useState(9);
  const listRef = useRef(null);
  const [loadFail, setLoadFail] = useState("");

  useEffect(() => {
    Promise.all([subjectService.list(), reviewSessionService.summary()])
      .then(([s, r]) => setData({ subjects: s.data, bySubject: r.data.bySubject || {} }))
      .catch((err) => setLoadFail(err.apiMessage || "Không thể tải dữ liệu"));
  }, []);

  // Số bài mỗi trang tính theo chiều cao màn hình: danh sách luôn vừa khít, không phải cuộn trong khung.
  const hasLessons = !!data && Object.values(data.bySubject).some((v) => v.byLesson.length > 0);
  useEffect(() => {
    if (!hasLessons) return undefined;
    const calc = () => {
      const w = window.innerWidth;
      const cols = w >= 1280 ? 3 : w >= 640 ? 2 : 1;
      const el = listRef.current;
      if (w < 1024 || !el) {
        setPageSize(cols === 1 ? 5 : 8); // màn nhỏ: trang cuộn tự nhiên
        return;
      }
      const top = el.getBoundingClientRect().top + window.scrollY;
      const avail = window.innerHeight - top - BOTTOM_PAD;
      const rows = Math.max(2, Math.floor((avail + ROW_GAP) / (ROW_H + ROW_GAP)));
      setPageSize(rows * cols);
    };
    calc();
    window.addEventListener("resize", calc);
    return () => window.removeEventListener("resize", calc);
  }, [hasLessons, subjectSel]);

  if (loadFail) return <LoadError message={loadFail} />;
  if (!user?.grade) return <Navigate to="/chon-lop" replace />;
  if (!data) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Spinner />
      </div>
    );
  }

  const { subjects, bySubject } = data;
  const stat = (s) => bySubject[s._id] || { due: 0, mastered: 0, byLesson: [] };
  // Chưa chọn thì mở sẵn môn còn nhiều câu cần ôn hơn
  const current = subjects.find((s) => s._id === subjectSel) || [...subjects].sort((a, b) => stat(b).due - stat(a).due)[0];
  const { due, mastered, byLesson } = current ? stat(current) : { due: 0, mastered: 0, byLesson: [] };
  const subjectName = current?.name || "";
  const lessons = [...byLesson].sort((a, b) => b.count - a.count);
  const pages = Math.max(1, Math.ceil(lessons.length / pageSize));
  const page = Math.min(pageIdx, pages - 1);
  const shown = lessons.slice(page * pageSize, (page + 1) * pageSize);
  const shortcut = "flex h-full min-h-[4rem] items-center gap-3 rounded-[1.25rem] px-5 py-2 shadow-elevation-1 transition hover:-translate-y-0.5";

  return (
    <div className="page lg:flex lg:h-full lg:flex-col">
      <PageHeader
        icon={BookOpen}
        tone="green"
        title={`Ôn tập — ${user.grade.name}`}
        right={
          <Tabs
            value={current?._id}
            onChange={(id) => {
              setSubjectSel(id);
              setPageIdx(0);
            }}
            items={subjects.map((s) => ({ key: s._id, label: s.name, count: stat(s).due }))}
          />
        }
      />

      <div className="mt-4 flex flex-col gap-4 lg:min-h-0 lg:flex-1">
        <section className="flex shrink-0 flex-col items-center gap-3 rounded-[1.25rem] bg-gradient-to-br from-violet-600 to-indigo-500 px-5 py-3 text-center text-white shadow-elevation-2 sm:flex-row sm:gap-4 sm:text-left">
          <OwlMascot className="h-14 w-14 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-display text-2xl font-black">{due > 0 ? `${due} câu ${subjectName} đang chờ em ôn lại` : mastered > 0 ? `Em đã ôn hết các câu sai môn ${subjectName}` : `Em chưa có câu sai nào môn ${subjectName}`}</p>
            {due === 0 && <p className="mt-1 font-semibold text-white/85">{mastered > 0 ? "Giỏi lắm!" : "Làm bài luyện tập hoặc kiểm tra, câu nào sai sẽ hiện ở đây."}</p>}
          </div>
          <Link to={due > 0 ? "/on-lai-cau-sai" : "/kiem-tra"} state={due > 0 ? { subject: current?._id } : undefined} className="shrink-0 rounded-full bg-white px-6 py-2 font-display text-base font-black text-violet-700 shadow-[0_3px_0_0_rgba(0,0,0,0.2)] transition hover:-translate-y-0.5">
            {due > 0 ? (
              <>
                <RotateCcw className="mr-1.5 inline h-4 w-4" /> Ôn ngay
              </>
            ) : (
              "Làm kiểm tra"
            )}
          </Link>
        </section>

        {/* Ba lối tắt chia đều bề ngang; chưa có bài cần ôn thì kéo cao cho đầy khung */}
        <div className={cn("grid shrink-0 gap-4 sm:grid-cols-2", lessons.length === 0 && "lg:flex-1 lg:shrink")}>
          {current && (
            <Link to={`/lop/${user.grade.slug}/${current.slug}`} className={cn(shortcut, (SUBJECT_STYLES[current.slug] || { bg: "bg-emerald-50" }).bg)}>
              <Img3D name={(SUBJECT_STYLES[current.slug] || { icon: "books" }).icon} className="h-11 w-11 shrink-0" />
              <span className="min-w-0 flex-1 font-display text-lg font-black text-slate-800">Xem lại bài {current.name}</span>
              <ChevronRight className="h-6 w-6 shrink-0 text-slate-400" />
            </Link>
          )}
          <Link to={`/thong-ke`} className={cn(shortcut, "bg-white")}>
            <BarChart3 className="h-10 w-10 shrink-0 text-secondary" />
            <span className="min-w-0 flex-1 font-display text-lg font-black text-slate-800">Thống kê theo từng bài</span>
            <ChevronRight className="h-6 w-6 shrink-0 text-slate-400" />
          </Link>
        </div>

        {lessons.length > 0 && (
          <section className="flex flex-1 flex-col rounded-[1.25rem] bg-white p-5 shadow-elevation-1 lg:min-h-0">
            <div className="flex min-h-10 flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-xl font-black text-slate-800">Phần em cần ôn nhiều nhất</h2>
              {pages > 1 && (
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setPageIdx((i) => Math.max(0, i - 1))} disabled={page === 0} aria-label="Trang trước" className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-violet-100 hover:text-violet-700 disabled:opacity-40">
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <span className="min-w-[4.5rem] text-center font-display font-black text-slate-700">{page + 1} / {pages}</span>
                  <button type="button" onClick={() => setPageIdx((i) => Math.min(pages - 1, i + 1))} disabled={page >= pages - 1} aria-label="Trang sau" className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-violet-100 hover:text-violet-700 disabled:opacity-40">
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>
              )}
            </div>
            <ul ref={listRef} className="mt-4 grid flex-1 auto-rows-fr gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {shown.map((l) => (
                <li key={l.lesson} className="min-w-0">
                  <Link to="/on-lai-cau-sai" state={{ lesson: l.lesson, subject: current?._id }} className="flex h-full min-h-[4.5rem] items-center gap-3 rounded-2xl bg-slate-50 px-4 py-2.5 text-base leading-snug transition hover:bg-violet-50">
                    <span className="min-w-0 flex-1 break-words font-bold text-slate-800">{l.title}</span>
                    <span className="shrink-0 rounded-full bg-violet-100 px-3 py-0.5 text-sm font-extrabold text-violet-700">{l.count} câu</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
