import { assetUrl } from "../../../lib/assetUrl.js";
import { Link } from "react-router-dom";
import { Plus, Pencil, Trash2, X, ArrowUp, ArrowDown, ExternalLink, ChevronRight, Video, BookOpen, ListChecks, Dumbbell } from "lucide-react";
import Button from "../../../components/ui/Button.jsx";
import Spinner from "../../../components/ui/Spinner.jsx";
import IdBadge from "../../../components/common/IdBadge.jsx";
import { Card, Field, IconButton, StatusChip, inputClass } from "./adminUi.jsx";
import { cn } from "../../../lib/utils";
import { EMPTY_LESSON, LESSON_LABEL, prefixOf } from "./lessonShared.jsx";

export default function LessonPanel({ activeChapter, busy, chapterId, chapters, deleteLesson, grade, highlightLessonId, lessonForm, lessons, loadingLessons, missingCount, moveLesson, onlyMissing, saveLesson, setLessonForm, setOnlyMissing, shownLessons, subject }) {
  return (
    <Card className="p-4">
      {!activeChapter ? (
        <p className="py-10 text-center text-slate-400">Chọn một chủ đề để xem các bài học.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-400">
                {subject?.name} · {grade?.name} · Học kỳ {activeChapter.semester || 1}
              </p>
              <h2 className="font-display text-h3 leading-tight text-slate-800">{activeChapter.title}</h2>
            </div>
            <Button onClick={() => setLessonForm({ ...EMPTY_LESSON, title: prefixOf(LESSON_LABEL, lessons.length + 1) })}>
              <Plus className="h-4 w-4" /> Thêm bài học
            </Button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <button
              type="button"
              onClick={() => setOnlyMissing(false)}
              className={cn("rounded-full px-3 py-1 font-bold", !onlyMissing ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-600")}
            >
              Tất cả ({lessons.length})
            </button>
            <button
              type="button"
              onClick={() => setOnlyMissing(true)}
              className={cn("rounded-full px-3 py-1 font-bold", onlyMissing ? "bg-amber-500 text-white" : "bg-amber-50 text-amber-700")}
            >
              Còn thiếu nội dung ({missingCount})
            </button>
          </div>

          {lessonForm && (
            <form onSubmit={saveLesson} className="mt-3 grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200 sm:grid-cols-2">
              <p className="font-bold text-slate-700 sm:col-span-2">{lessonForm._id ? "Sửa bài học" : "Bài học mới"}</p>
              <Field label="Tên bài học" required className="sm:col-span-2">
                <input
                  className={inputClass}
                  value={lessonForm.title}
                  onChange={(e) => setLessonForm((f) => ({ ...f, title: e.target.value }))}
                  required
                  autoFocus
                />
              </Field>
              <Field label="Mô tả ngắn" hint="Không bắt buộc — hiện dưới tên bài học." className="sm:col-span-2">
                <input
                  className={inputClass}
                  value={lessonForm.description}
                  onChange={(e) => setLessonForm((f) => ({ ...f, description: e.target.value }))}
                />
              </Field>
              <Field
                label="Số câu ngẫu nhiên mỗi lượt luyện tập"
                hint="0 = học sinh làm toàn bộ câu hỏi của bài. Nhập 10 → mỗi lượt bốc ngẫu nhiên 10 câu."
                className="sm:col-span-2"
              >
                <input
                  type="number"
                  min={0}
                  className={cn(inputClass, "w-40")}
                  value={lessonForm.randomQuestionCount ?? 0}
                  onChange={(e) => setLessonForm((f) => ({ ...f, randomQuestionCount: e.target.value }))}
                />
              </Field>
              {lessonForm._id && (
                <Field label="Thuộc chủ đề" className="sm:col-span-2">
                  <select
                    className={inputClass}
                    value={lessonForm.chapter || chapterId}
                    onChange={(e) => setLessonForm((f) => ({ ...f, chapter: e.target.value }))}
                  >
                    {chapters.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <label className="flex items-center gap-2 font-semibold text-slate-600">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-primary"
                  checked={lessonForm.isPublished}
                  onChange={(e) => setLessonForm((f) => ({ ...f, isPublished: e.target.checked }))}
                />
                Hiện cho học sinh
              </label>
              <label className="flex items-center gap-2 font-semibold text-slate-600">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-primary"
                  checked={lessonForm.isTrial}
                  onChange={(e) => setLessonForm((f) => ({ ...f, isTrial: e.target.checked }))}
                />
                Cho khách học thử (không cần đăng nhập)
              </label>
              <div className="flex gap-2 sm:col-span-2">
                <Button type="submit" disabled={busy}>
                  {lessonForm._id ? "Lưu thay đổi" : "Thêm bài học"}
                </Button>
                <Button type="button" variant="outline" onClick={() => setLessonForm(null)}>
                  <X className="h-4 w-4" /> Huỷ
                </Button>
              </div>
            </form>
          )}

          {loadingLessons ? (
            <div className="flex justify-center py-8">
              <Spinner />
            </div>
          ) : (
            <div className="mt-3 divide-y divide-slate-100 rounded-xl ring-1 ring-slate-100">
              <div className="flex items-center gap-3 bg-slate-50 px-3 py-2 text-xs font-black uppercase tracking-wide text-slate-400">
                <span className="w-8 shrink-0 text-center">STT</span>
                <span>Tên bài học</span>
              </div>
              {shownLessons.map((lesson) => {
                const index = lessons.findIndex((l) => l._id === lesson._id);
                return (
                  <div
                    key={lesson._id}
                    className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 p-3", lesson._id === highlightLessonId && "bg-primary/5")}
                  >
                    <div className="flex min-w-0 grow basis-72 items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 font-bold text-slate-500">
                        {index + 1}
                      </span>
                      <Link to={`/admin/bai-hoc/${lesson._id}/on-tap`} className="group min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 font-display text-lg font-bold leading-snug text-slate-800 group-hover:text-primary">
                          {lesson.title}
                          {!lesson.isPublished && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-bold text-slate-600">Đang ẩn</span>}
                          {lesson.isTrial && <span className="rounded-full bg-secondary/10 px-2 py-0.5 text-xs font-bold text-secondary">Học thử</span>}
                          <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-primary" />
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          <StatusChip ok={lesson.hasVideo}>
                            <Video className="h-3.5 w-3.5" /> {lesson.hasVideo ? "Có video" : "Chưa có video"}
                          </StatusChip>
                          <StatusChip ok={lesson.hasContent}>
                            <BookOpen className="h-3.5 w-3.5" /> {lesson.hasContent ? "Có lý thuyết" : "Chưa có lý thuyết"}
                          </StatusChip>
                          <StatusChip ok={lesson.questionCount > 0} warn={lesson.questionCount === 0}>
                            <ListChecks className="h-3.5 w-3.5" /> {lesson.questionCount} câu hỏi
                          </StatusChip>
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-sm font-semibold text-slate-600">
                            <Dumbbell className="h-3.5 w-3.5" />
                            {lesson.practiceSetCount > 0
                              ? `${lesson.practiceSetCount} bài luyện tập`
                              : lesson.randomQuestionCount > 0
                              ? `Luyện tập: ${lesson.randomQuestionCount} câu ngẫu nhiên`
                              : "Luyện tập bằng toàn bộ câu hỏi"}
                          </span>
                        </div>
                      </Link>
                    </div>
                    <div className="ml-auto flex shrink-0 items-center gap-1">
                      {!onlyMissing && (
                        <>
                          <IconButton title="Lên trên" disabled={index === 0 || busy} onClick={() => moveLesson(index, -1)}>
                            <ArrowUp className="h-4 w-4" />
                          </IconButton>
                          <IconButton title="Xuống dưới" disabled={index === lessons.length - 1 || busy} onClick={() => moveLesson(index, 1)}>
                            <ArrowDown className="h-4 w-4" />
                          </IconButton>
                        </>
                      )}
                      <IconButton
                        title="Sửa tên / trạng thái"
                        onClick={() =>
                          setLessonForm({
                            _id: lesson._id,
                            title: lesson.title,
                            description: lesson.description || "",
                            isPublished: lesson.isPublished,
                            isTrial: !!lesson.isTrial,
                            randomQuestionCount: lesson.randomQuestionCount || 0,
                            chapter: lesson.chapter,
                          })
                        }
                      >
                        <Pencil className="h-4 w-4" />
                      </IconButton>
                      <a
                        href={assetUrl(`/bai/${lesson._id}`)}
                        target="_blank"
                        rel="noreferrer"
                        title="Xem như học sinh"
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-primary/40 hover:text-primary"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                      <IconButton title="Xoá bài học" tone="danger" onClick={() => deleteLesson(lesson)}>
                        <Trash2 className="h-4 w-4" />
                      </IconButton>
                      <IdBadge id={lesson._id} label="Bài học" always className="hidden xl:inline-flex" />
                    </div>
                  </div>
                );
              })}
              {shownLessons.length === 0 && (
                <p className="py-8 text-center text-slate-400">
                  {onlyMissing ? "Tất cả bài học đã đủ video, lý thuyết và câu hỏi 🎉" : "Chủ đề này chưa có bài học nào."}
                </p>
              )}
            </div>
          )}
        </>
      )}
    </Card>
  );
}
