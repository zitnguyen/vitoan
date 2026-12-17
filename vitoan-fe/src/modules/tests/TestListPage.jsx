import { useEffect, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { Lock, ClipboardCheck, PlayCircle, CheckCircle2, RotateCcw, Clock, Inbox, Divide, BookOpenText, BookMarked } from "../../components/ui/icons.jsx";
import { subjectService, testService, chapterService } from "../../api/services";
import { useAuth } from "../../context/AuthContext.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import { cn } from "../../lib/utils";
import PageHeader, { HeaderStat } from "../../components/ui/PageHeader.jsx";
import Tabs from "../../components/ui/Tabs.jsx";
import Chip from "../../components/ui/Chip.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import ItemCard from "../../components/ui/ItemCard.jsx";
import { getLastSubject, setLastSubject } from "../../lib/lastSubject.js";
import LoadError from "../../components/ui/LoadError.jsx";
import { LEVEL_LABEL } from "./testTakingShared.js";

const SUBJECT_ICON = { toan: Divide, "tieng-viet": BookOpenText };
const TERM_LABEL = { midterm: "Giữa kỳ", final: "Cuối kỳ" };
const LEVEL_TONE = { easy: "blue", medium: "amber", hard: "rose" };

const LEVEL_ORDER = { easy: 0, medium: 1, hard: 2 };
const sortTopic = (a, b) =>
  (a.chapter?.order ?? 999) - (b.chapter?.order ?? 999) || (LEVEL_ORDER[a.level] ?? 1) - (LEVEL_ORDER[b.level] ?? 1) || a.title.localeCompare(b.title, "vi");
const sortTerm = (a, b) =>
  (a.semester || 1) - (b.semester || 1) || (a.testType === b.testType ? 0 : a.testType === "midterm" ? -1 : 1) || a.title.localeCompare(b.title, "vi");

function TestCard({ test }) {
  const completed = !!test.lastAttempt;
  const locked = !!test.locked;
  const total = test.lastAttempt?.totalQuestions;
  const meta = [
    <Chip key="level" tone={LEVEL_TONE[test.level] || "slate"}>{LEVEL_LABEL[test.level] || "—"}</Chip>,
    <Chip key="n">{test.questionCount} câu</Chip>,
    test.timeLimitSeconds > 0 && (
      <Chip key="t" icon={Clock}>
        {Math.round(test.timeLimitSeconds / 60)} phút
      </Chip>
    ),
    test.testType !== "topic" && <Chip key="s">Học kỳ {test.semester || 1}</Chip>,
  ];
  return (
    <ItemCard
      // đề bị khoá: bấm vào là sang bài học đầu tiên em còn thiếu
      to={locked && test.nextLessonId ? `/bai/${test.nextLessonId}` : `/kiem-tra/${test._id}`}
      disabled={locked && !test.nextLessonId}
      tone={locked ? "amber" : completed ? "green" : "violet"}
      icon={locked ? <Lock className="h-7 w-7 text-amber-600" /> : completed ? <CheckCircle2 className="h-8 w-8" /> : <ClipboardCheck className="h-8 w-8" />}
      title={test.title}
      badge={test.testType !== "topic" && <Chip tone="violet">{TERM_LABEL[test.testType]}</Chip>}
      meta={meta}
      footer={
        locked ? (
          <Chip tone="amber" icon={Lock}>
            Cần học xong {test.learnedLessons}/{test.requiredLessons} bài
          </Chip>
        ) : completed ? (
          <span>
            Cao nhất <b className="text-primary">{test.bestScore}/{total}</b> · gần nhất {test.lastAttempt.score}/{total} · {test.attemptCount} lần
          </span>
        ) : (
          "Chưa làm"
        )
      }
      action={
        <span
          className={cn(
            "flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-5 py-2.5 text-base font-black transition",
            locked
              ? "bg-amber-100 text-amber-800 group-hover:bg-amber-200"
              : completed
              ? "border-2 border-slate-200 text-slate-700 group-hover:border-primary/50 group-hover:text-primary"
              : "bg-primary text-white shadow-[0_4px_0_0_#1d4ed8] group-hover:bg-primary-dark"
          )}
        >
          {locked ? <BookOpenText className="h-5 w-5" /> : completed ? <RotateCcw className="h-5 w-5" /> : <PlayCircle className="h-5 w-5" />}
          {locked ? "Học tiếp" : completed ? "Làm lại" : "Bắt đầu"}
        </span>
      }
    />
  );
}

function TestSection({ title, tests, emptyText }) {
  const done = tests.filter((t) => t.lastAttempt).length;
  return (
    <section className="mt-6">
      <h2 className="section-title">
        {title}
        {tests.length > 0 && <Chip tone="blue" className="ml-2">{done}/{tests.length} đã làm</Chip>}
      </h2>
      {tests.length === 0 ? (
        <EmptyState icon={Inbox} className="mt-3">{emptyText}</EmptyState>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
          {tests.map((test) => (
            <TestCard key={test._id} test={test} />
          ))}
        </div>
      )}
    </section>
  );
}

export default function TestListPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const chapterParam = searchParams.get("chapter");
  const subjectParam = searchParams.get("mon");
  const [subjects, setSubjects] = useState([]);
  const [activeSubjectId, setActiveSubjectId] = useState(null);
  const [tests, setTests] = useState([]);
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

  // Một lần gọi cho cả hai nhóm đề (trước đây gọi hai lần nên chờ gấp đôi)
  useEffect(() => {
    if (!user?.grade || !activeSubjectId) return;
    setLoading(true);
    testService
      .list({ subject: activeSubjectId, grade: user.grade._id })
      .then((res) => {
        setTests(res.data);
        setLoading(false);
      })
      .catch((err) => setLoadFail(err.apiMessage || "Không thể tải dữ liệu"));
  }, [user?.grade, activeSubjectId]);

  if (loadFail) return <LoadError message={loadFail} />;

  if (!user?.grade) {
    return <Navigate to="/chon-lop" replace />;
  }

  const topicTests = tests.filter((t) => t.testType === "topic").sort(sortTopic);
  const termTests = tests.filter((t) => t.testType !== "topic").sort(sortTerm);
  const doneCount = tests.filter((t) => t.lastAttempt).length;

  return (
    <div className="page">
      <PageHeader
        icon={ClipboardCheck}
        tone="orange"
        title={`Kiểm tra — ${user.grade.name}`}
        right={loading ? null : <HeaderStat icon={CheckCircle2} value={`${doneCount}/${tests.length}`} label="đề đã làm" />}
      />

      <Tabs
        className="mt-5"
        value={activeSubjectId}
        onChange={(id) => {
          setActiveSubjectId(id);
          setLastSubject(subjects.find((s) => s._id === id)?.slug);
        }}
        items={subjects.map((s) => ({ key: s._id, label: s.name, icon: SUBJECT_ICON[s.slug] || BookMarked }))}
      />

      {loading ? (
        <div className="mt-10 flex justify-center">
          <Spinner />
        </div>
      ) : (
        <>
          <TestSection title="Kiểm tra theo chủ đề" tests={topicTests} emptyText="Chưa có bài kiểm tra chủ đề nào." />
          <TestSection title="Kiểm tra giữa kỳ & cuối kỳ" tests={termTests} emptyText="Chưa có bài kiểm tra giữa kỳ hoặc cuối kỳ nào." />
        </>
      )}
    </div>
  );
}
