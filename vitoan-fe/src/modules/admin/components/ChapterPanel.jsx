import { Plus, Pencil, Trash2, ArrowUp, ArrowDown, FolderOpen } from "lucide-react";
import Button from "../../../components/ui/Button.jsx";
import { Card, Field, IconButton, inputClass } from "./adminUi.jsx";
import { cn } from "../../../lib/utils";
import { EMPTY_CHAPTER, CHAPTER_LABEL, prefixOf } from "./lessonShared.jsx";

export default function ChapterPanel({ busy, chapterForm, chapterId, chapters, deleteChapter, grade, moveChapter, saveChapter, setChapterForm, setParams, subject }) {
  return (
    <Card className="p-3 lg:self-start">
      <div className="flex items-center justify-between px-1">
        <p className="font-display text-lg font-bold text-slate-800">Chủ đề ({chapters.length})</p>
        <Button onClick={() => setChapterForm({ ...EMPTY_CHAPTER, title: prefixOf(CHAPTER_LABEL, chapters.length + 1) })} className="px-3 py-1.5 text-sm">
          <Plus className="h-4 w-4" /> Thêm chủ đề
        </Button>
      </div>

      {chapterForm && (
        <form onSubmit={saveChapter} className="mt-3 space-y-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
          <p className="font-bold text-slate-700">
            {chapterForm._id ? "Sửa chủ đề" : "Chủ đề mới"} · {subject?.name} {grade?.name}
          </p>
          <Field label="Tên chủ đề" required>
            <input
              className={inputClass}
              value={chapterForm.title}
              onChange={(e) => setChapterForm((f) => ({ ...f, title: e.target.value }))}
              required
              autoFocus
            />
          </Field>
          <Field label="Học kỳ">
            <div className="flex gap-2">
              {[1, 2].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setChapterForm((f) => ({ ...f, semester: s }))}
                  className={cn(
                    "flex-1 rounded-xl py-2 font-bold ring-1",
                    chapterForm.semester === s ? "bg-primary text-white ring-primary" : "bg-white text-slate-600 ring-slate-200"
                  )}
                >
                  Học kỳ {s}
                </button>
              ))}
            </div>
          </Field>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy} className="flex-1">
              {chapterForm._id ? "Lưu" : "Thêm"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setChapterForm(null)}>
              Huỷ
            </Button>
          </div>
        </form>
      )}

      <div className="mt-2 space-y-3">
        {[1, 2].map((sem) => {
          const list = chapters.filter((c) => (c.semester || 1) === sem);
          if (list.length === 0) return null;
          return (
            <div key={sem}>
              <p className="px-2 pb-1 text-sm font-bold uppercase tracking-wide text-slate-400">Học kỳ {sem}</p>
              <div className="space-y-1">
                {list.map((c, i) => {
                  const selected = c._id === chapterId;
                  return (
                    <div
                      key={c._id}
                      onClick={() => setParams({ "chu-de": c._id })}
                      className={cn(
                        "group cursor-pointer rounded-xl px-3 py-2.5 transition",
                        selected ? "bg-primary/10 ring-1 ring-primary/30" : "hover:bg-slate-50"
                      )}
                    >
                      <div className="flex items-start gap-2">
                        <FolderOpen className={cn("mt-0.5 h-5 w-5 shrink-0", selected ? "text-primary" : "text-slate-400")} />
                        <div className="min-w-0 flex-1">
                          <p className={cn("font-bold leading-snug", selected ? "text-primary" : "text-slate-700")}>{c.title}</p>
                          <p className="text-sm text-slate-400">{c.lessonCount} bài học</p>
                        </div>
                      </div>
                      <div
                        className={cn("mt-2 flex justify-end gap-1", selected ? "flex" : "hidden group-hover:flex")}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <IconButton title="Lên trên" disabled={i === 0 || busy} onClick={() => moveChapter(list, i, -1)}>
                          <ArrowUp className="h-4 w-4" />
                        </IconButton>
                        <IconButton title="Xuống dưới" disabled={i === list.length - 1 || busy} onClick={() => moveChapter(list, i, 1)}>
                          <ArrowDown className="h-4 w-4" />
                        </IconButton>
                        <IconButton title="Sửa chủ đề" onClick={() => setChapterForm({ _id: c._id, title: c.title, semester: c.semester || 1 })}>
                          <Pencil className="h-4 w-4" />
                        </IconButton>
                        <IconButton title="Xoá chủ đề" tone="danger" onClick={() => deleteChapter(c)}>
                          <Trash2 className="h-4 w-4" />
                        </IconButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
        {chapters.length === 0 && <p className="px-2 py-4 text-slate-400">Chưa có chủ đề nào. Bấm "Thêm chủ đề" để bắt đầu.</p>}
      </div>
    </Card>
  );
}
