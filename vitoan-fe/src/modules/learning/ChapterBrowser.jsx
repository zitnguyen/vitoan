import { Link } from "react-router-dom";
import { ChevronRight, Lock, PlayCircle, PenLine, Search, CheckCircle2, Trophy } from "../../components/ui/icons.jsx";
import IdBadge from "../../components/common/IdBadge.jsx";
import LessonAvatar from "./LessonAvatar.jsx";
import { cn } from "../../lib/utils";
import { Img3D } from "../../lib/icons3d.jsx";
import { currentSemester, SEMESTER_RANGE } from "../../lib/semester.js";
import { LessonStatusPill } from "./lessonListShared.jsx";

export default function ChapterBrowser({ activeChapter, activeSemester, chapterLessons, chapterTests, completedCount, completedLessonIds, filteredChapters, isStudent, lessons, lessonsPanelRef, search, selectChapter, selectSemester, semesterTests, setSearch, statusByLesson, subjectUi, testsDone, user }) {
  return (
    <div id="chu-de" className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
      {/* ── Cột trái: danh sách chủ đề ── */}
      <div className="overflow-clip rounded-[1.25rem] bg-white shadow-elevation-2">
        <div className="m-3 mb-0 grid grid-cols-2 rounded-full bg-slate-100 p-1">
          {[1, 2].map((sem) => (
            <button
              key={sem}
              type="button"
              onClick={() => selectSemester(sem)}
              className={cn(
                "rounded-full py-2 font-display text-base font-black transition",
                activeSemester === sem ? "bg-white text-[#0b2340] shadow" : "text-slate-400 hover:text-slate-700"
              )}
            >
              Học kỳ {sem}
              <span className="block text-xs font-bold text-slate-400">
                {SEMESTER_RANGE[sem]}
                {currentSemester() === sem && " · hiện tại"}
              </span>
            </button>
          ))}
        </div>
        <div className="px-3 pt-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-300" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm chủ đề..."
              className="w-full rounded-full bg-slate-50 py-2.5 pl-9 pr-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        </div>
        {filteredChapters.length === 0 ? (
          <p className="px-4 py-4 text-sm text-slate-400">Không tìm thấy chủ đề phù hợp.</p>
        ) : (
          <div className="space-y-1.5 p-3">
            {filteredChapters.map((chapter, ci) => {
              const selected = activeChapter?._id === chapter._id;
              const cLessons = lessons.filter((l) => l.chapter === chapter._id);
              const cDone = cLessons.filter((l) => completedLessonIds.has(l._id)).length;
              const cFinished = cLessons.length > 0 && cDone >= cLessons.length;
              return (
                <button
                  key={chapter._id}
                  type="button"
                  onClick={() => selectChapter(chapter._id)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition",
                    selected ? cn(subjectUi.soft, "ring-2", subjectUi.ring) : "hover:bg-slate-50"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display text-base font-black",
                      cFinished ? "bg-green-100" : selected ? cn("bg-gradient-to-br text-white shadow", subjectUi.active) : "bg-slate-100 text-slate-500"
                    )}
                  >
                    {cFinished ? <Img3D name="check" className="h-6 w-6" /> : ci + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block font-display text-[16px] font-black leading-snug", selected ? subjectUi.text : "text-slate-700")}>
                      {chapter.title}
                    </span>
                    <span className="mt-1 flex items-center gap-2">
                      <span className="h-1.5 flex-1 overflow-clip rounded-full bg-slate-100">
                        <span
                          className="block h-full rounded-full bg-gradient-to-r from-primary to-sky-400"
                          style={{ width: `${cLessons.length ? (cDone / cLessons.length) * 100 : 0}%` }}
                        />
                      </span>
                      <span className="text-xs font-bold text-slate-400">
                        {cDone}/{cLessons.length}
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {semesterTests.length > 0 && (
          <div className="space-y-1.5 border-t border-slate-100 p-3">
            {semesterTests.map(({ type, label, test }) => (
              <Link
                key={type}
                to={`/kiem-tra/${test._id}`}
                className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-violet-50 to-pink-50 px-3.5 py-2.5 transition hover:-translate-y-0.5"
              >
                <Img3D name="clipboard" className="h-8 w-8 shrink-0" />
                <span className="flex-1 font-display text-base font-black text-slate-700">{label}</span>
                {test.attemptCount > 0 && (
                  <span className="text-xs font-semibold text-slate-400">
                    {test.bestScore}/{test.questionCount}
                  </span>
                )}
                <ChevronRight className="h-4 w-4 text-slate-300" />
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* ── Cột phải: bài học của chủ đề ── */}
      <div ref={lessonsPanelRef} className="rounded-[1.25rem] bg-white p-4 shadow-elevation-2 sm:p-6">
        {!activeChapter ? (
          <p className="py-10 text-center text-sm text-slate-400">Chọn một chủ đề bên trái để xem chi tiết.</p>
        ) : (
          <>
            <div className={cn("flex flex-wrap items-center justify-between gap-4 rounded-[1.5rem] px-5 py-4", subjectUi.soft)}>
              <div className="flex min-w-0 items-center gap-4">
                <Img3D name={subjectUi.icon || "books"} className="h-14 w-14 shrink-0" />
                <div className="min-w-0">
                  <h2 className="font-display text-2xl font-black leading-tight text-[#0b2340] sm:text-3xl">{activeChapter.title}</h2>
                  <IdBadge id={activeChapter._id} label="Chủ đề" className="mt-1" />
                </div>
              </div>
              <div className="flex gap-3 text-center">
                <div className="rounded-2xl bg-white px-4 py-2 shadow-sm">
                  <p className="text-xs font-extrabold uppercase text-slate-400">Đã học</p>
                  <p className="font-display text-xl font-black text-primary">
                    {completedCount}/{chapterLessons.length}
                  </p>
                </div>
                <div className="rounded-2xl bg-white px-4 py-2 shadow-sm">
                  <p className="text-xs font-extrabold uppercase text-slate-400">Kiểm tra</p>
                  <p className="font-display text-xl font-black text-violet-500">
                    {testsDone}/{chapterTests.length}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              {chapterLessons.map((lesson, idx) => {
                const locked = !user && !lesson.isTrial;
                const st = statusByLesson.get(lesson._id);
                const completed = completedLessonIds.has(lesson._id);
                return (
                  <div
                    key={lesson._id}
                    className={cn(
                      "group flex flex-wrap items-center gap-3 rounded-[1.25rem] p-3 transition hover:-translate-y-0.5 sm:flex-nowrap sm:gap-4",
                      completed ? "bg-gradient-to-r from-green-50 to-lime-50 ring-1 ring-green-200" : "bg-white ring-1 ring-slate-100 hover:shadow-elevation-1 hover:ring-slate-200"
                    )}
                  >
                    <Link to={locked ? "/dang-nhap" : `/bai/${lesson._id}`} className="relative shrink-0">
                      <LessonAvatar seed={lesson._id} idx={idx} number={idx + 1} className="h-14 w-14" />
                      {(locked || completed) && (
                        <span
                          className={cn(
                            "absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full text-white ring-2 ring-white",
                            locked ? "bg-slate-400" : "bg-green-500"
                          )}
                        >
                          {locked ? <Lock className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                        </span>
                      )}
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link
                        to={locked ? "/dang-nhap" : `/bai/${lesson._id}`}
                        className={cn(
                          "block break-words font-display text-xl font-black leading-snug hover:text-primary sm:truncate",
                          locked ? "text-slate-500" : "text-[#0b2340]"
                        )}
                      >
                        {lesson.title}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        {isStudent && <LessonStatusPill status={st?.status} learnPercent={st?.learnPercent} />}
                        {!user && lesson.isTrial && (
                          <span className="rounded-full bg-secondary/10 px-2.5 py-0.5 text-xs font-bold text-secondary">Học thử miễn phí</span>
                        )}
                        {locked && <span className="text-xs font-semibold text-slate-400">Đăng nhập để mở bài học</span>}
                        <IdBadge id={lesson._id} label="Bài" />
                      </div>
                    </div>
                    {!locked && (
                      <div className="flex w-full shrink-0 justify-end gap-2.5 sm:w-auto">
                        <Link
                          to={`/bai/${lesson._id}`}
                          className="inline-flex min-h-[2.75rem] items-center justify-center gap-2 rounded-full bg-primary px-6 py-2.5 text-base font-black text-white shadow-[0_4px_0_0_#1d4ed8] transition hover:-translate-y-0.5 active:translate-y-0.5"
                        >
                          <PlayCircle className="h-5 w-5" /> Học
                        </Link>
                        <Link
                          to={`/bai/${lesson._id}/luyen-tap`}
                          className="inline-flex min-h-[2.75rem] items-center justify-center gap-2 rounded-full bg-amber-100 px-5 py-2.5 text-base font-black text-amber-800 shadow-[0_4px_0_0_#fcd34d] transition hover:-translate-y-0.5 hover:bg-amber-200 active:translate-y-0.5"
                        >
                          <PenLine className="h-5 w-5" /> Luyện tập
                        </Link>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {chapterTests.length > 0 && (
              <div className="mt-4 space-y-2">
                {chapterTests.map((test) => (
                  <Link
                    key={test._id}
                    to={`/kiem-tra/${test._id}`}
                    className="group flex items-center gap-4 rounded-[1.25rem] bg-gradient-to-r from-violet-100 via-fuchsia-50 to-pink-100 p-4 transition hover:-translate-y-0.5"
                  >
                    <Img3D name="clipboard" className="h-14 w-14 shrink-0 transition group-hover:rotate-6" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Bài kiểm tra chủ đề</p>
                      <p className="line-clamp-2 font-display text-lg font-black text-[#0b2340]">{test.title}</p>
                      {test.attemptCount > 0 && (
                        <p className="flex items-center gap-1 text-xs font-semibold text-slate-500">
                          <Trophy className="h-3.5 w-3.5 text-amber-500" /> Cao nhất {test.bestScore}/{test.questionCount} · đã làm{" "}
                          {test.attemptCount} lần
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-5 py-2 text-sm font-extrabold text-white shadow-md">
                      {test.attemptCount > 0 ? "Làm lại" : "Làm bài"}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
