import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronRight } from "../../components/ui/icons.jsx";
import { gradeService, subjectService, lessonService, chapterService, attemptService, testService } from "../../api/services";
import Spinner from "../../components/ui/Spinner.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { cn } from "../../lib/utils";
import { Img3D } from "../../lib/icons3d.jsx";
import { currentSemester } from "../../lib/semester.js";
import { setLastSubject } from "../../lib/lastSubject.js";
import LoadError from "../../components/ui/LoadError.jsx";
import { SUBJECT_STYLES } from "./lessonListShared.jsx";
import ChapterBrowser from "./ChapterBrowser.jsx";

const PAGE_CACHE = new Map();
let GRADES_SUBJECTS = null;

async function fetchPageData({ gradeSlug, subjectSlug, isStudent }) {
  if (!GRADES_SUBJECTS) {
    const [gradesRes, subjectsRes] = await Promise.all([gradeService.list(), subjectService.list()]);
    GRADES_SUBJECTS = { grades: gradesRes.data, subjects: subjectsRes.data };
  }
  const { grades, subjects } = GRADES_SUBJECTS;
  const grade = grades.find((g) => g.slug === gradeSlug) || null;
  const subject = subjects.find((s) => s.slug === subjectSlug);
  const data = { grade, grades, subjects, chapters: [], lessons: [], tests: [], continueItem: null, completedLessonIds: new Set() };
  if (!grade || !subject) return data;

  const [chaptersRes, lessonsRes, testsRes] = await Promise.all([
    chapterService.list({ grade: grade._id, subject: subject._id }),
    lessonService.list({ grade: grade._id, subject: subject._id }),
    testService.list({ grade: grade._id, subject: subject._id }).catch(() => ({ data: [] })),
  ]);
  data.chapters = chaptersRes.data;
  data.lessons = lessonsRes.data;
  data.tests = testsRes.data;

  if (isStudent) {
    try {
      const lessonIds = new Set(lessonsRes.data.map((l) => l._id));
      const [progressRes, historyRes, completedRes] = await Promise.all([
        attemptService.myProgressList(),
        attemptService.myHistory(),
        attemptService.completedLessons(),
      ]);
      const inProgress = progressRes.data.find((p) => lessonIds.has(p.lesson?._id));
      const recent = historyRes.data.find((a) => a.lesson && lessonIds.has(a.lesson._id));
      if (inProgress) {
        data.continueItem = {
          title: inProgress.lesson.title,
          sub: `Đang làm dở ${inProgress.answered}/${inProgress.total} câu`,
          to: inProgress.practiceSet ? `/luyen-tap/${inProgress.practiceSet._id}` : `/bai/${inProgress.lesson._id}/luyen-tap`,
        };
      } else if (recent) {
        data.continueItem = { title: recent.lesson.title, sub: "Bài học gần nhất", to: `/bai/${recent.lesson._id}` };
      }
      data.completedLessonIds = new Set(completedRes.data);
    } catch {
      // phần gợi ý & tiến độ là phụ — lỗi thì bỏ qua
    }
  }
  return data;
}

export default function LessonListPage() {
  const { gradeSlug, subjectSlug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const chapterParam = searchParams.get("chu-de");
  const navigate = useNavigate();
  const { user } = useAuth();
  const isStudent = user?.role === "Student";
  useEffect(() => setLastSubject(subjectSlug), [subjectSlug]);
  const [grade, setGrade] = useState(null);
  const [grades, setGrades] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [chapters, setChapters] = useState([]);
  const [lessons, setLessons] = useState([]);
  const [tests, setTests] = useState([]);
  const [activeSemester, setActiveSemester] = useState(currentSemester());
  const [search, setSearch] = useState("");
  const [continueItem, setContinueItem] = useState(null);
  const [completedLessonIds, setCompletedLessonIds] = useState(new Set());
  const [statusByLesson, setStatusByLesson] = useState(new Map());
  const [loading, setLoading] = useState(true);
  const [loadFail, setLoadFail] = useState("");
  const [stale, setStale] = useState(false);

  function apply(data) {
    setGrade(data.grade);
    setGrades(data.grades);
    setSubjects(data.subjects);
    setChapters(data.chapters);
    setLessons(data.lessons);
    setTests(data.tests);
    setContinueItem(data.continueItem);
    setCompletedLessonIds(data.completedLessonIds);
  }

  // Đường dẫn môn không tồn tại (gõ sai) → về môn đầu tiên thay vì hiện trang trống.
  useEffect(() => {
    if (subjects.length > 0 && !subjects.some((s) => s.slug === subjectSlug)) {
      navigate(`/lop/${gradeSlug}/${subjects[0].slug}`, { replace: true });
    }
  }, [subjects, subjectSlug, gradeSlug, navigate]);

  // Học sinh chỉ học đúng lớp đã chọn: vào link lớp khác thì đưa về lớp của em.
  useEffect(() => {
    if (isStudent && user?.grade?.slug && gradeSlug !== user.grade.slug) {
      navigate(`/lop/${user.grade.slug}/${subjectSlug}`, { replace: true });
    }
  }, [isStudent, user?.grade?.slug, gradeSlug, subjectSlug, navigate]);

  useEffect(() => {
    let cancelled = false;
    const key = `${gradeSlug}/${subjectSlug}/${isStudent ? user?.id || user?._id : "guest"}`;
    const cached = PAGE_CACHE.get(key);
    if (cached) {
      apply(cached);
      setLoading(false);
    } else if (!grades.length) {
      setLoading(true);
    }
    setStale(!cached);
    fetchPageData({ gradeSlug, subjectSlug, isStudent })
      .then((data) => {
        if (cancelled) return;
        PAGE_CACHE.set(key, data);
        apply(data);
        setLoadFail("");
      })
      .catch((err) => !cancelled && setLoadFail(err.apiMessage || "Không thể tải dữ liệu"))
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
        setStale(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gradeSlug, subjectSlug, isStudent]);

  const lessonsPanelRef = useRef(null);

  const activeChapter = useMemo(() => {
    const fromParam = chapters.find((c) => c._id === chapterParam);
    if (fromParam) return fromParam;
    return chapters.find((c) => (c.semester || 1) === activeSemester) || chapters[0] || null;
  }, [chapters, chapterParam, activeSemester]);

  useEffect(() => {
    if (activeChapter) setActiveSemester(activeChapter.semester || 1);
  }, [activeChapter]);

  useEffect(() => {
    if (!isStudent || !activeChapter) return;
    let cancelled = false;
    attemptService
      .lessonStatus(activeChapter._id)
      .then((res) => {
        if (cancelled) return;
        setStatusByLesson((prev) => new Map([...prev, ...res.data.map((s) => [s.lesson, s])]));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeChapter, isStudent]);

  function selectChapter(id) {
    setSearchParams({ "chu-de": id }, { replace: true });
    // Đổi chủ đề khi đang cuộn ở dưới → đưa danh sách bài của chủ đề mới về đầu.
    requestAnimationFrame(() => {
      const el = lessonsPanelRef.current;
      if (!el) return;
      const headerH = document.querySelector("header")?.offsetHeight || 0;
      const top = el.getBoundingClientRect().top + window.scrollY - headerH - 16;
      if (window.scrollY > top) window.scrollTo({ top, behavior: "smooth" });
    });
  }

  function selectSemester(sem) {
    setActiveSemester(sem);
    const first = chapters.find((c) => (c.semester || 1) === sem);
    if (first) selectChapter(first._id);
  }

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Spinner />
      </div>
    );
  }

  if (loadFail && !chapters.length) return <LoadError message={loadFail} />;

  const filteredChapters = chapters
    .filter((c) => (c.semester || 1) === activeSemester)
    .filter((c) => c.title.toLowerCase().includes(search.trim().toLowerCase()));
  const chapterLessons = activeChapter ? lessons.filter((l) => l.chapter === activeChapter._id) : [];
  const chapterTests = activeChapter
    ? tests.filter((t) => t.chapter?._id === activeChapter._id || t.chapter === activeChapter._id)
    : [];
  const completedCount = chapterLessons.filter((l) => completedLessonIds.has(l._id)).length;
  const subjectUi = SUBJECT_STYLES[subjectSlug] || SUBJECT_STYLES.toan;
  const testsDone = chapterTests.filter((t) => t.attemptCount > 0).length;
  const semesterTests = [
    { type: "midterm", label: "Kiểm tra giữa kỳ" },
    { type: "final", label: "Kiểm tra cuối kỳ" },
  ]
    .map((x) => ({ ...x, test: tests.find((t) => t.testType === x.type && (t.semester || 1) === activeSemester) }))
    .filter((x) => x.test);

  return (
    <div className="min-h-[70vh]">
      <div className="mx-auto max-w-[92rem] lg:px-8 px-4 pb-10 pt-5">
        <section className="relative overflow-clip rounded-[2rem] px-6 py-6 sm:px-8" style={{ background: subjectUi.hero }}>
          <div aria-hidden className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-white/45 blur-2xl" />
          <div className="relative flex flex-wrap items-center gap-x-8 gap-y-5">
            <div className="min-w-[15rem] flex-1">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-display text-4xl font-black text-[#0b2340] sm:text-5xl">{grade?.name || "Chọn lớp"}</h1>
                {!(isStudent && user?.grade?.slug) && grades.length > 1 && (
                <select
                  value={gradeSlug}
                  onChange={(e) => navigate(`/lop/${e.target.value}/${subjectSlug}`)}
                  className="cursor-pointer rounded-full bg-white/90 px-4 py-2 text-sm font-black text-slate-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  aria-label="Đổi lớp"
                >
                  {grades.filter((g) => !(isStudent && user?.grade?.slug) || g.slug === user.grade.slug).map((g) => (
                    <option key={g._id} value={g.slug}>
                      {g.name}
                    </option>
                  ))}
                </select>
                )}
              </div>
              <div className="mt-4 inline-flex rounded-full bg-white/70 p-1.5 shadow-sm backdrop-blur">
                {subjects.map((s) => {
                  const st = SUBJECT_STYLES[s.slug] || { label: s.name, icon: "books", active: "from-primary to-emerald-500" };
                  const active = s.slug === subjectSlug;
                  return (
                    <Link
                      key={s._id}
                      to={`/lop/${gradeSlug}/${s.slug}`}
                      className={cn(
                        "flex items-center gap-2 rounded-full px-5 py-2 font-display text-base font-black transition",
                        active ? cn("bg-gradient-to-r text-white shadow-md", st.active) : "text-slate-500 hover:text-slate-800"
                      )}
                    >
                      <Img3D name={st.icon} className="h-6 w-6 text-current" /> {st.label}
                    </Link>
                  );
                })}
              </div>
            </div>
            {isStudent && lessons.length > 0 && (
              <div className="flex items-center gap-3 rounded-2xl bg-white/85 px-5 py-3 shadow-sm backdrop-blur">
                <Img3D name="trophy" className="h-10 w-10" />
                <div>
                  <p className="font-display text-2xl font-black text-[#0b2340]">
                    {lessons.filter((l) => completedLessonIds.has(l._id)).length}/{lessons.length}
                  </p>
                  <p className="text-sm font-bold text-slate-500">bài đã học môn {subjectUi.label || "này"}</p>
                </div>
              </div>
            )}
            <div className="relative hidden h-28 w-28 shrink-0 sm:block">
              <span aria-hidden className="absolute inset-2 rounded-full bg-white/60 blur-md" />
              <Img3D name={subjectUi.art || "books"} className="relative h-full w-full drop-shadow-[0_10px_14px_rgba(11,35,64,0.18)]" />
            </div>
          </div>
        </section>

        <div className={cn("transition-opacity duration-200", stale && "pointer-events-none opacity-50")} aria-busy={stale}>
        {/* ===== Gợi ý: tiếp tục học + báo cáo ===== */}
        {isStudent && (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Link
              to={continueItem?.to || (activeChapter ? `/lop/${gradeSlug}/${subjectSlug}?chu-de=${activeChapter._id}` : "#")}
              className="group flex items-center gap-4 rounded-[1.5rem] bg-gradient-to-r from-primary to-emerald-500 p-4 text-white shadow-[0_14px_30px_-16px_rgba(0,177,79,0.8)] transition hover:-translate-y-0.5"
            >
              <Img3D name="rocket" className="h-14 w-14 shrink-0 text-white transition group-hover:-translate-y-1 group-hover:rotate-6" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-black uppercase tracking-wide text-white/80">{continueItem ? continueItem.sub : "Bắt đầu học"}</p>
                <p className="max-sm:break-words sm:truncate font-display text-lg font-black">
                  {continueItem ? continueItem.title : "Chọn một bài học bên dưới"}
                </p>
              </div>
              {continueItem && (
                <span className="shrink-0 rounded-full bg-white px-4 py-2 text-sm font-black text-primary shadow">
                  Tiếp tục
                </span>
              )}
            </Link>
            <Link
              to="/thong-ke"
              className="group flex items-center gap-4 rounded-[1.5rem] bg-white p-4 shadow-elevation-2 transition hover:-translate-y-0.5"
            >
              <Img3D name="chart" className="h-14 w-14 shrink-0 transition group-hover:scale-110" />
              <div className="flex-1">
                <p className="font-display text-lg font-black text-[#0b2340]">Báo cáo học tập</p>
                <p className="text-caption text-slate-400">Xem phần kiến thức em hay sai</p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-slate-300 group-hover:text-secondary" />
            </Link>
          </div>
        )}

        {chapters.length === 0 ? (
          <div className="mt-5 flex flex-col items-center rounded-[1.75rem] bg-white p-10 text-center shadow-elevation-1">
            <Img3D name="hourglassRun" className="h-20 w-20" />
            <p className="mt-3 font-display text-xl font-black text-[#0b2340]">Bài học đang được chuẩn bị</p>
            <p className="mt-1 font-semibold text-slate-500">Lớp/môn này chưa có bài học — em quay lại sau nhé!</p>
          </div>
        ) : (
          <ChapterBrowser activeChapter={activeChapter} activeSemester={activeSemester} chapterLessons={chapterLessons} chapterTests={chapterTests} completedCount={completedCount} completedLessonIds={completedLessonIds} filteredChapters={filteredChapters} isStudent={isStudent} lessons={lessons} lessonsPanelRef={lessonsPanelRef} search={search} selectChapter={selectChapter} selectSemester={selectSemester} semesterTests={semesterTests} setSearch={setSearch} statusByLesson={statusByLesson} subjectUi={subjectUi} testsDone={testsDone} user={user} />
        )}
        </div>
      </div>
    </div>
  );
}
