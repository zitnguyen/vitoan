import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ImagePlus, Link2, Loader2, Pencil, Trash2 } from "lucide-react";
import AdminLessonHeader from "../../components/admin/AdminLessonHeader.jsx";
import { AdminPage, Card } from "../../components/admin/adminUi.jsx";
import { lessonService, questionService, reviewContentService, uploadService } from "../../api/services";
import Spinner from "../../components/ui/Spinner.jsx";
import { cn } from "../../lib/utils";
import { useDialog } from "../../context/DialogContext.jsx";

const LETTERS = ["A", "B", "C", "D"];
const FILTERS = [
  { key: "all", label: "Tất cả" },
  { key: "with", label: "Có ảnh" },
  { key: "without", label: "Chưa có ảnh" },
];

const hasAny = (q) => !!q.imageUrl || (q.choiceImages || []).some(Boolean);

// Một ô ảnh: xem trước + Tải ảnh khác / Dán link / Bỏ ảnh. Lưu ngay khi đổi.
function ImageSlot({ url, label, onSave, size = "lg" }) {
  const dialog = useDialog();
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [linkDraft, setLinkDraft] = useState(null); // null = đang ẩn ô dán link

  async function run(fn) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(err.apiMessage || "Không lưu được ảnh");
    } finally {
      setBusy(false);
    }
  }

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await run(async () => {
      const res = await uploadService.image(file);
      await onSave(res.data.url);
    });
  }

  async function saveLink(e) {
    e.preventDefault();
    const value = (linkDraft || "").trim();
    if (value && !/^(https?:\/\/|\/uploads\/)/i.test(value)) {
      setError("Link ảnh phải bắt đầu bằng https:// hoặc /uploads/");
      return;
    }
    await run(() => onSave(value));
    setLinkDraft(null);
  }

  async function onRemove() {
    if (!(await dialog.confirm({ message: `Bỏ ${label.toLowerCase()}?`, confirmText: "Bỏ ảnh" }))) return;
    await run(() => onSave(""));
  }

  const box = size === "lg" ? "h-36 w-full" : "h-24 w-full";
  return (
    <div className="min-w-0">
      <p className="mb-1 text-xs font-bold text-slate-500">{label}</p>
      <div className={cn("relative flex items-center justify-center overflow-hidden rounded-xl bg-slate-50 ring-1 ring-slate-200", box)}>
        {url ? <img src={url} alt="" className="max-h-full max-w-full object-contain" /> : <span className="text-xs font-semibold text-slate-400">Chưa có ảnh</span>}
        {busy && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/70">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1 rounded-lg bg-secondary px-2 py-1 text-xs font-bold text-white hover:bg-secondary-dark disabled:opacity-60">
          <ImagePlus className="h-3.5 w-3.5" /> {url ? "Đổi ảnh" : "Tải ảnh"}
        </button>
        <button type="button" disabled={busy} onClick={() => setLinkDraft(linkDraft === null ? url || "" : null)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-600 ring-1 ring-slate-200 hover:text-primary disabled:opacity-60">
          <Link2 className="h-3.5 w-3.5" /> Link
        </button>
        {url && (
          <button type="button" disabled={busy} onClick={onRemove} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-rose-500 ring-1 ring-rose-200 hover:bg-rose-50 disabled:opacity-60">
            <Trash2 className="h-3.5 w-3.5" /> Bỏ
          </button>
        )}
      </div>
      {linkDraft !== null && (
        <form onSubmit={saveLink} className="mt-1.5 flex gap-1">
          <input
            autoFocus
            value={linkDraft}
            onChange={(e) => setLinkDraft(e.target.value)}
            placeholder="https://… hoặc /uploads/…"
            className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-primary"
          />
          <button type="submit" disabled={busy} className="rounded-lg bg-primary px-2 py-1 text-xs font-bold text-white disabled:opacity-60">
            Lưu
          </button>
        </form>
      )}
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="hidden" onChange={onFile} />
      {error && <p className="mt-1 text-xs font-semibold text-rose-600">{error}</p>}
    </div>
  );
}

// Tab "Ảnh" của một bài học: xem và sửa nhanh MỌI ảnh trong bài — ảnh lý thuyết, ảnh câu hỏi, ảnh từng đáp án.
export default function AdminLessonImagesPage() {
  const { lessonId } = useParams();
  const [lesson, setLesson] = useState(null);
  const [review, setReview] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      lessonService.getOne(lessonId),
      questionService.listByLesson(lessonId),
      reviewContentService.getByLesson(lessonId).catch(() => ({ data: null })),
    ]).then(([l, q, r]) => {
      setLesson(l.data);
      setQuestions(q.data);
      setReview(r.data);
      setLoading(false);
    });
  }, [lessonId]);

  const shown = useMemo(() => questions.filter((q) => (filter === "with" ? hasAny(q) : filter === "without" ? !hasAny(q) : true)), [questions, filter]);
  const withImg = questions.filter(hasAny).length;

  async function saveQuestion(q, patch) {
    const res = await questionService.update(q._id, patch);
    setQuestions((list) => list.map((x) => (x._id === q._id ? { ...x, ...res.data } : x)));
  }

  function saveChoiceImage(q, idx, url) {
    const n = (q.choices || []).length;
    const imgs = [...(q.choiceImages || [])];
    while (imgs.length < n) imgs.push("");
    imgs[idx] = url;
    return saveQuestion(q, { choiceImages: imgs.some(Boolean) ? imgs.slice(0, n) : [] });
  }

  async function saveReviewImage(url) {
    const res = await reviewContentService.update(review._id, { imageUrl: url });
    setReview(res.data);
  }

  if (loading) {
    return (
      <AdminPage>
        <div className="flex justify-center py-20">
          <Spinner />
        </div>
      </AdminPage>
    );
  }

  return (
    <AdminPage>
      <AdminLessonHeader lesson={lesson} active="anh" />

      <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <p className="font-display text-lg font-bold text-slate-800">Ảnh trong bài</p>
            <p className="mt-1 text-sm text-slate-500">
              <b className="text-slate-700">{withImg}</b>/{questions.length} câu hỏi có ảnh. Đổi ảnh ở đây được lưu ngay, học sinh thấy ở lần mở câu hỏi tiếp theo.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFilter(f.key)}
                  className={cn("rounded-full px-3 py-1 text-sm font-bold", filter === f.key ? "bg-primary text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-slate-400">Ảnh tải lên: PNG, JPG, GIF hoặc WEBP. Ảnh nên rõ nét, nền sáng, đúng nội dung câu hỏi.</p>
          </Card>
          <Card>
            <p className="mb-2 font-bold text-slate-800">Ảnh phần lý thuyết</p>
            {review ? (
              <ImageSlot url={review.imageUrl} label="Ảnh minh hoạ lý thuyết" onSave={saveReviewImage} />
            ) : (
              <p className="text-sm text-slate-500">
                Bài này chưa có phần lý thuyết.{" "}
                <Link to={`/admin/bai-hoc/${lessonId}/on-tap`} className="font-bold text-primary hover:underline">
                  Tạo lý thuyết
                </Link>
              </p>
            )}
          </Card>
        </div>

        <div className="space-y-3">
          {shown.length === 0 && <Card className="text-center text-slate-500">Không có câu hỏi nào trong mục này.</Card>}
          {shown.map((q) => {
            const isFill = q.type === "fill_blank" || q.type === "listen_fill";
            const choices = q.choices || [];
            const qNo = questions.indexOf(q) + 1;
            return (
              <Card key={q._id}>
                <div className="flex items-start gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 font-black text-slate-600">{qNo}</span>
                  <p className="min-w-0 flex-1 whitespace-pre-line font-semibold text-slate-800">{q.text}</p>
                  <Link to={`/admin/bai-hoc/${lessonId}/cau-hoi?q=${q._id}`} title="Sửa toàn bộ câu hỏi" className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-primary">
                    <Pencil className="h-4 w-4" />
                  </Link>
                </div>
                <div className={cn("mt-3 grid gap-3", isFill ? "sm:grid-cols-[260px]" : "sm:grid-cols-[220px_minmax(0,1fr)]")}>
                  <ImageSlot url={q.imageUrl} label="Ảnh câu hỏi" onSave={(url) => saveQuestion(q, { imageUrl: url })} />
                  {!isFill && choices.length > 0 && (
                    <div className={cn("grid gap-3", choices.length === 2 ? "grid-cols-2" : "grid-cols-2 xl:grid-cols-4")}>
                      {choices.map((c, i) => (
                        <ImageSlot
                          key={i}
                          size="sm"
                          url={q.choiceImages?.[i] || ""}
                          label={`${LETTERS[i]}. ${c}${i === q.correctIndex ? " ✓" : ""}`}
                          onSave={(url) => saveChoiceImage(q, i, url)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    </AdminPage>
  );
}
