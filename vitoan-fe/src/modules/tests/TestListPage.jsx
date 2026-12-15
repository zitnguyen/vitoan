import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { Lock, ClipboardCheck, PlayCircle, CheckCircle2, RotateCcw, Clock, Inbox, Divide, BookOpenText, BookMarked } from "../../components/ui/icons.jsx";
import { subjectService, testService, chapterService } from "../../api/services";
import { useAuth } from "../../context/AuthContext.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import { cn } from "../../lib/utils";
import PageHeader, { HeaderStat } from "../../components/ui/PageHeader.jsx";
import { getLastSubject, setLastSubject } from "../../lib/lastSubject.js";
import LoadError from "../../components/ui/LoadError.jsx";

const SUBJECT_ICON = { toan: Divide, "tieng-viet": BookOpenText };
const LEVEL_LABEL = { easy: "Dễ", medium: "Trung bình", hard: "Khó" };
const LEVEL_COLOR = {
  easy: "bg-primary/10 text-primary",
  medium: "bg-amber-100 text-amber-700",
  hard: "bg-rose-100 text-rose-600",
};
const TEST_TYPE_LABEL = { midterm: "Giữa kỳ", final: "Cuối kỳ" };

const LEVEL_ORDER = { easy: 0, medium: 1, hard: 2 };
const sortTopic = (a, b) =>
  (a.chapter?.order ?? 999) - (b.chapter?.order ?? 999) || (LEVEL_ORDER[a.level] ?? 1) - (LEVEL_ORDER[b.level] ?? 1) || a.title.localeCompare(b.title, "vi");
const sortTerm = (a, b) =>
  (a.semester || 1) - (b.semester || 1) || (a.testType === b.testType ? 0 : a.testType === "midterm" ? -1 : 1) || a.title.localeCompare(b.title, "vi");

function TestCard({ test }) {
  const completed = !!test.lastAttempt;
  const locked = !!test.locked;
  return (
    <Link
      to={locked ? "#" : `/kiem-tra/${test._id}`}
      onClick={(e) => locked && e.preventDefault()}
      aria-disabled={locked}
      className={cn(
        "group flex items-center gap-4 rounded-2xl bg-white px-4 py-3 shadow-elevation-1 ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-elevation-2 hover:ring-primary/30",
        locked && "cursor-not-allowed opacity-70 hover:translate-y-0"
      )}
    >
      <span
        className={cn(
          "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl",
          completed ? "bg-gradient-to-br from-green-50 to-lime-100" : "bg-gradient-to-br from-violet-50 to-sky-100"
        )}
      >
        {completed ? <CheckCircle2 className="h-8 w-8" /> : <ClipboardCheck className="h-8 w-8" />}
      </span>
      <div className="flex-1">
        <p className="font-display text-base font-bold leading-snug text-slate-800 sm:text-lg">
          {test.title}
          {test.testType !== "topic" && (
            <span className="ml-2 rounded-full bg-vietnamese/10 px-2 py-0.5 text-caption font-semibold text-vietnamese">
              {TEST_TYPE_LABEL[test.testType]}
            </span>
          )}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-caption text-slate-500">
          <span
            className={cn(
              "rounded-full px-2 py-0.5 font-bold",
              completed ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"
            )}
          >
            {completed ? `Đã làm ${test.attemptCount} lần` : "Chưa làm"}
          </span>
          {test.chapter?.title ? (
            <span>{/^chủ đề/i.test(test.chapter.title) ? test.chapter.title : `Chủ đề: ${test.chapter.title}`}</span>
          ) : (
            test.testType !== "topic" && <span>Học kỳ {test.semester || 1}</span>
          )}
          <span className={cn("rounded-full px-2 py-0.5 font-semibold", LEVEL_COLOR[test.level])}>
            {LEVEL_LABEL[test.level]}
          </span>
          <span>{test.questionCount} câu</span>
          {test.timeLimitSeconds > 0 && (
            <span className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" /> {Math.round(test.timeLimitSeconds / 60)} phút
            </span>
          )}
          {locked && (
            <span className="flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-700">
              <Lock className="h-3.5 w-3.5" /> Cần học xong {test.learnedLessons}/{test.requiredLessons} bài
            </span>
          )}
          {completed && (
            <span className="font-semibold text-primary">
              Cao nhất {test.bestScore}/{test.lastAttempt.totalQuestions} · gần nhất {test.lastAttempt.score}/{test.lastAttempt.totalQuestions}
            </span>
          )}
        </div>
      </div>
      <span
        className={cn(
          "shrink-0 whitespace-nowrap rounded-full px-6 py-3 text-base font-black transition min-h-[2.75rem]",
          locked
            ? "bg-slate-100 text-slate-400"
            : completed
            ? "border-2 border-slate-200 text-slate-700 group-hover:border-primary/50 group-hover:text-primary"
            : "bg-primary text-white shadow-[0_4px_0_0_#1d4ed8] group-hover:bg-primary-dark"
        )}
      >
        {locked ? (
          <span className="flex items-center gap-1">
            <Lock className="h-3.5 w-3.5" /> Chưa mở
          </span>
        ) : completed ? (
          <span className="flex items-center gap-1">
            <RotateCcw className="h-5 w-5" /> Làm lại
          </span>
        ) : (
          <span className="flex items-center gap-1">
            <PlayCircle className="h-5 w-5" /> Bắt đầu
          </span>
        )}
      </span>
    </Link>
  );
}

export default function TestListPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const chapterParam = searchParams.get("chapter");
  const subjectParam = searchParams.get("mon");
  const [subjects, setSubjects] = useState([]);
  const [activeSubjectId, setActiveSubjectId] = useState(null);
  const [topicTests, setTopicTests] = useState([]);
  const [termTests, setTermTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadFail, setLoadFail] = useState("");

  useEffect(() => {
    if (!user?.grade) return;
    subjectService.list().then(async (res) => {
      setSubjects(res.data);
      const bySlug = (slug) => res.data.find((s) => s.slug === slug)?._id;
      let initialSubjectId = bySlug(subjectParam) || bySlug(getLastSubject()) || res.data[0]?._id || null;
      if (chapterParam) {
        try {
          const chapterRes = await chapterService.list({});
          const chapter = chapterRes.data.find((c) => c._id === chapterParam);
          if (chapter?.subject) initialSubjectId = chapter.subject._id || chapter.subject;
        } catch {
          // ignore, fall back to first subject
        }
      }
      setActiveSubjectId(initialSubjectId);
    }).catch((err) => setLoadFail(err.apiMessage || "Không thể tải dữ liệu"));
  }, [user?.grade, chapterParam, subjectParam]);

  useEffect(() => {
    if (!user?.grade || !activeSubjectId) return;
    setLoading(true);
    Promise.all([
      testService.list({ testType: "topic", grade: user.grade._id, subject: activeSubjectId }),
      testService.list({ subject: activeSubjectId, grade: user.grade._id }),
    ]).then(([topicRes, allRes]) => {
      setTopicTests([...topicRes.data].sort(sortTopic));
      setTermTests(allRes.data.filter((t) => t.testType !== "topic").sort(sortTerm));
      setLoading(false);
    }).catch((err) => setLoadFail(err.apiMessage || "Không thể tải dữ liệu"));
  }, [user?.grade, activeSubjectId]);

  if (loadFail) return <LoadError message={loadFail} />;

  if (!user?.grade) {
    return <Navigate to="/chon-lop" replace />;
  }

  return (
    <div className="page">
      <PageHeader
        icon={ClipboardCheck}
        tone="orange"
        title={`Kiểm tra — ${user.grade.name}`}
        subtitle="Làm bài kiểm tra để xem em nhớ bài đến đâu"
      />

      <div className="mt-5 flex gap-2">
        {subjects.map((subject) => {
          const Icon = SUBJECT_ICON[subject.slug] || BookMarked;
          const active = subject._id === activeSubjectId;
          return (
            <button
              key={subject._id}
              type="button"
              onClick={() => {
                setActiveSubjectId(subject._id);
                setLastSubject(subject.slug);
              }}
              className={cn("pill", active && "pill-active")}
            >
              <Icon className="h-4 w-4" /> {subject.name}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="mt-10 flex justify-center">
          <Spinner />
        </div>
      ) : (
        <>
          <section className="mt-5">
            <h2 className="section-title">Kiểm tra theo chủ đề</h2>
            {topicTests.length === 0 ? (
              <div className="mt-3 flex flex-col items-center rounded-2xl bg-white p-8 text-center shadow-elevation-1">
                <Inbox className="h-7 w-7 text-slate-300" />
                <p className="mt-2 text-caption text-slate-500">Chưa có bài kiểm tra chủ đề nào.</p>
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-2">
                {topicTests.map((test) => (
                  <TestCard key={test._id} test={test} />
                ))}
              </div>
            )}
          </section>

          <section className="mt-5">
            <h2 className="section-title">Kiểm tra giữa kỳ &amp; cuối kỳ</h2>
            {termTests.length === 0 ? (
              <div className="mt-3 flex flex-col items-center rounded-2xl bg-white p-8 text-center shadow-elevation-1">
                <Inbox className="h-7 w-7 text-slate-300" />
                <p className="mt-2 text-caption text-slate-500">Chưa có bài kiểm tra giữa kỳ/cuối kỳ nào.</p>
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-2">
                {termTests.map((test) => (
                  <TestCard key={test._id} test={test} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
