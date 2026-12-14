import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { Pencil, Trash2, CheckCircle2, Plus, Sparkles, Search, Download, Upload } from "lucide-react";
import { lessonService, questionService } from "../../../api/services";
import QuestionImportDialog, { exportQuestionsXlsx } from "../components/QuestionImportDialog.jsx";
import { stamp } from "../../../lib/excelIO";
import Button from "../../../components/ui/Button.jsx";
import Spinner from "../../../components/ui/Spinner.jsx";
import AdminLessonHeader from "../components/AdminLessonHeader.jsx";
import { AdminPage, Card, Field, IconButton, inputClass } from "../components/adminUi.jsx";
import { cn } from "../../../lib/utils";
import { useDialog } from "../../../context/DialogContext.jsx";
import { TYPE_LABELS, isRight, DIFFICULTY_LABEL, FILL_TYPES, EMPTY_FORM } from "../components/questionShared.js";
import QuestionForm from "../components/QuestionForm.jsx";

export default function AdminQuestionsPage() {
  const dialog = useDialog();
  const { lessonId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const focusId = searchParams.get("q");
  const formRef = useRef(null);
  const [lesson, setLesson] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState("");
  const [version, setVersion] = useState(0);
  const [aiOpen, setAiOpen] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [exporting, setExporting] = useState(false);

  async function exportExcel() {
    setExporting(true);
    try {
      const res = await questionService.exportAll({ lesson: lessonId });
      if (!res.data.length) {
        await dialog.alert({ message: "Bài học này chưa có câu hỏi để xuất. Hãy dùng 'Nhập Excel' → tải tệp mẫu." });
        return;
      }
      await exportQuestionsXlsx(res.data, `cau-hoi-${(lesson?.title || "bai-hoc").replace(/[\\/:*?"<>|]/g, "")}-${stamp()}.xlsx`);
    } catch (err) {
      await dialog.alert({ message: err.apiMessage || "Không xuất được tệp" });
    } finally {
      setExporting(false);
    }
  }
  const [aiCount, setAiCount] = useState(5);
  const [aiDifficulty, setAiDifficulty] = useState("easy");
  const [aiDrafts, setAiDrafts] = useState([]);
  const [generating, setGenerating] = useState(false);

  async function loadQuestions() {
    const res = await questionService.listByLesson(lessonId);
    setQuestions(res.data);
    setVersion((v) => v + 1);
  }

  useEffect(() => {
    setLoading(true);
    setForm(null);
    setEditingId(null);
    setAiDrafts([]);
    Promise.all([lessonService.getOne(lessonId), questionService.listByLesson(lessonId)]).then(([lessonRes, questionsRes]) => {
      setLesson(lessonRes.data);
      setQuestions(questionsRes.data);
      setLoading(false);
    });
  }, [lessonId]);

  useEffect(() => {
    if (!focusId || questions.length === 0) return;
    const q = questions.find((x) => x._id === focusId);
    if (q) startEdit(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId, questions.length]);

  async function scrollToForm() {
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  async function startEdit(question) {
    setEditingId(question._id);
    setError("");
    setForm({
      type: question.type || "multiple_choice",
      text: question.text,
      audioText: question.audioText || "",
      imageUrl: question.imageUrl || "",
      choices: question.choices?.length
        ? question.type === "true_false"
          ? [...question.choices]
          : [...question.choices, "", "", "", ""].slice(0, 4)
        : ["", "", "", ""],
      choiceImages: [...(question.choiceImages || []), "", "", "", ""].slice(0, question.type === "true_false" ? 2 : 4),
      correctIndex: question.correctIndex || 0,
      correctIndexes: question.correctIndexes?.length ? [...question.correctIndexes] : [],
      correctText: question.correctText || "",
      explanation: question.explanation || "",
      difficulty: question.difficulty || "easy",
    });
    scrollToForm();
  }

  async function startCreate() {
    setEditingId(null);
    setError("");
    setForm({ ...EMPTY_FORM });
    scrollToForm();
  }

  async function changeType(type) {
    setForm((f) => ({
      ...f,
      type,
      choices: type === "true_false" ? ["Đúng", "Sai"] : f.choices.length === 2 ? ["", "", "", ""] : f.choices,
      choiceImages: type === "true_false" ? ["", ""] : (f.choiceImages || []).length === 2 ? ["", "", "", ""] : f.choiceImages || ["", "", "", ""],
      correctIndex: 0,
      correctIndexes: [],
    }));
  }

  async function closeForm() {
    setEditingId(null);
    setForm(null);
    if (focusId) setSearchParams({}, { replace: true });
  }

  async function updateChoice(idx, value) {
    setForm((f) => {
      const choices = [...f.choices];
      choices[idx] = value;
      return { ...f, choices };
    });
  }

  async function removeChoice(idx) {
    setForm((f) => ({
      ...f,
      choices: f.choices.filter((_, i) => i !== idx),
      correctIndex: f.correctIndex === idx ? 0 : f.correctIndex > idx ? f.correctIndex - 1 : f.correctIndex,
    }));
  }

  async function handleSubmit(e, keepOpen = false) {
    e.preventDefault();
    setError("");
    const isFill = FILL_TYPES.includes(form.type);
    if (isFill && !form.text.includes("___")) {
      setError('Câu điền chỗ trống cần có "___" (3 dấu gạch dưới) ở vị trí ô trống.');
      return;
    }
    if (form.type === "multi_choice" && form.correctIndexes.length < 2) {
      setError("Câu chọn nhiều đáp án cần đánh dấu ít nhất 2 đáp án đúng.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        correctIndex: form.type === "multi_choice" ? form.correctIndexes[0] : form.correctIndex,
        correctIndexes: form.type === "multi_choice" ? form.correctIndexes : [],
        lesson: lessonId,
        choices: isFill ? [] : form.choices.map((c) => c.trim()),
        // Ảnh đáp án song song với choices; nếu không đáp án nào có ảnh thì lưu mảng rỗng.
        choiceImages: isFill || !(form.choiceImages || []).some(Boolean) ? [] : form.choices.map((_, i) => form.choiceImages?.[i] || ""),
        correctText: isFill ? form.correctText.trim() : "",
      };
      if (editingId) await questionService.update(editingId, payload);
      else await questionService.create({ ...payload, order: questions.length + 1 });
      await loadQuestions();
      if (keepOpen && !editingId) setForm({ ...EMPTY_FORM, type: form.type, difficulty: form.difficulty });
      else closeForm();
    } catch (err) {
      setError(err.apiMessage || "Có lỗi xảy ra");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(q) {
    if (!(await dialog.confirm({ message: `Xoá câu hỏi "${q.text.slice(0, 60)}"?`, danger: true, confirmText: "Xoá" }))) return;
    await questionService.remove(q._id);
    if (editingId === q._id) closeForm();
    await loadQuestions();
  }

  async function handleGenerate(similarTo) {
    setError("");
    setGenerating(true);
    try {
      const res = await questionService.aiGenerate({ lessonId, count: similarTo ? 3 : aiCount, difficulty: aiDifficulty, similarTo });
      setAiDrafts(res.data);
      if (similarTo) window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err.apiMessage || "Không thể tạo câu hỏi bằng AI lúc này");
    } finally {
      setGenerating(false);
    }
  }

  function updateDraft(idx, patch) {
    setAiDrafts((list) => list.map((d, i) => (i === idx ? { ...d, ...patch, error: "" } : d)));
  }

  // Lưu thẳng câu nháp (đã chỉnh) vào bài học.
  async function saveDraft(idx) {
    const d = aiDrafts[idx];
    const choices = d.choices.map((c) => c.trim());
    if (!d.text.trim()) return setAiDrafts((l) => l.map((x, i) => (i === idx ? { ...x, error: "Câu hỏi đang trống." } : x)));
    const problem = choices.some((c) => !c)
      ? "Cần điền đủ 4 đáp án."
      : new Set(choices.map((c) => c.toLowerCase())).size !== 4
        ? "Các đáp án không được trùng nhau."
        : "";
    if (problem) return setAiDrafts((l) => l.map((x, i) => (i === idx ? { ...x, error: problem } : x)));
    try {
      await questionService.create({
        type: "multiple_choice",
        text: d.text.trim(),
        choices,
        correctIndex: d.correctIndex,
        explanation: (d.explanation || "").trim(),
        difficulty: d.difficulty,
        lesson: lessonId,
        order: questions.length + 1,
      });
      setAiDrafts((l) => l.filter((_, i) => i !== idx));
      await loadQuestions();
    } catch (err) {
      setAiDrafts((l) => l.map((x, i) => (i === idx ? { ...x, error: err.apiMessage || "Không lưu được" } : x)));
    }
  }

  function takeDraft(idx) {
    const d = aiDrafts[idx];
    setEditingId(null);
    setForm({ ...EMPTY_FORM, text: d.text, choices: d.choices, correctIndex: d.correctIndex, explanation: d.explanation, difficulty: d.difficulty });
    setAiDrafts((list) => list.filter((_, i) => i !== idx));
    scrollToForm();
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Spinner />
      </div>
    );
  }

  const isFill = form && FILL_TYPES.includes(form.type);
  const isCorrectChoice = (idx) => (form.type === "multi_choice" ? form.correctIndexes.includes(idx) : form.correctIndex === idx);
  const shown = questions
    .map((q, i) => ({ q, i }))
    .filter(({ q }) => !filter || q.text.toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <AdminPage>
      <AdminLessonHeader lesson={lesson} active="cau-hoi" version={version} />

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={startCreate}>
          <Plus className="h-4 w-4" /> Thêm câu hỏi
        </Button>
        <Button variant="outline" onClick={() => setAiOpen((o) => !o)} className="border-violet-200 text-violet-700 hover:bg-violet-50">
          <Sparkles className="h-4 w-4" /> Gợi ý câu hỏi bằng AI
        </Button>
        <Button variant="outline" onClick={exportExcel} disabled={exporting} title="Tải các câu của bài về Excel để sửa">
          <Download className="h-4 w-4" /> {exporting ? "Đang xuất..." : "Xuất Excel"}
        </Button>
        <Button variant="outline" onClick={() => setShowImport(true)} title="Nhập Excel: dòng có mã chỉ cập nhật nếu đã sửa">
          <Upload className="h-4 w-4" /> Nhập Excel
        </Button>
        {questions.length > 5 && (
          <div className="relative ml-auto w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className={`${inputClass} pl-9`} placeholder="Lọc câu hỏi..." value={filter} onChange={(e) => setFilter(e.target.value)} />
          </div>
        )}
      </div>

      {aiOpen && (
        <Card className="mt-3 bg-violet-50/60 ring-violet-100">
          <p className="text-sm text-violet-700">AI soạn nháp câu trắc nghiệm theo tên bài học. Em xem, sửa rồi mới lưu.</p>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <Field label="Số câu">
              <select className={cn(inputClass, "w-28")} value={aiCount} onChange={(e) => setAiCount(Number(e.target.value))}>
                {[3, 5, 8, 10].map((n) => (
                  <option key={n} value={n}>
                    {n} câu
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Mức độ">
              <select className={cn(inputClass, "w-40")} value={aiDifficulty} onChange={(e) => setAiDifficulty(e.target.value)}>
                {Object.entries(DIFFICULTY_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Button onClick={() => handleGenerate()} disabled={generating} className="bg-violet-600 hover:bg-violet-700">
              {generating ? "Đang soạn..." : "Soạn câu hỏi"}
            </Button>
          </div>
          {aiDrafts.length > 0 && (
            <div className="mt-3 grid gap-2 md:grid-cols-2">
              {aiDrafts.map((d, idx) => (
                <div key={idx} className="rounded-xl bg-white p-3 ring-1 ring-violet-100">
                  <textarea
                    rows={2}
                    className={cn(inputClass, "font-semibold")}
                    value={d.text}
                    onChange={(e) => updateDraft(idx, { text: e.target.value })}
                    placeholder="Nội dung câu hỏi"
                  />
                  <div className="mt-2 space-y-1.5">
                    {d.choices.map((c, i) => (
                      <div key={i} className={cn("flex items-center gap-2 rounded-xl border-2 p-1 pl-1.5", i === d.correctIndex ? "border-green-400 bg-green-50" : "border-slate-100")}>
                        <button
                          type="button"
                          onClick={() => updateDraft(idx, { correctIndex: i })}
                          title="Chọn làm đáp án đúng"
                          className={cn(
                            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold",
                            i === d.correctIndex ? "border-green-500 bg-green-500 text-white" : "border-slate-300 text-slate-500"
                          )}
                        >
                          {i === d.correctIndex ? <CheckCircle2 className="h-4 w-4" /> : "ABCD"[i]}
                        </button>
                        <input
                          className={cn(inputClass, "py-1.5")}
                          value={c}
                          onChange={(e) => updateDraft(idx, { choices: d.choices.map((x, j) => (j === i ? e.target.value : x)) })}
                          placeholder={`Đáp án ${"ABCD"[i]}`}
                        />
                      </div>
                    ))}
                  </div>
                  <input
                    className={cn(inputClass, "mt-2 py-1.5 text-sm")}
                    value={d.explanation || ""}
                    onChange={(e) => updateDraft(idx, { explanation: e.target.value })}
                    placeholder="Giải thích (không bắt buộc)"
                  />
                  {d.error && <p className="mt-1.5 text-sm font-semibold text-red-600">{d.error}</p>}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button onClick={() => saveDraft(idx)} className="px-3 py-1.5 text-sm">
                      Lưu luôn
                    </Button>
                    <Button variant="outline" onClick={() => takeDraft(idx)} className="px-3 py-1.5 text-sm" title="Mở form đầy đủ để thêm ảnh, đổi dạng câu…">
                      Mở form đầy đủ
                    </Button>
                    <Button variant="outline" onClick={() => setAiDrafts((l) => l.filter((_, i) => i !== idx))} className="px-3 py-1.5 text-sm">
                      Bỏ
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {error && !form && <p className="mt-3 rounded-xl bg-red-50 px-4 py-2.5 font-semibold text-red-600">{error}</p>}

      {form && (
        <QuestionForm changeType={changeType} closeForm={closeForm} editingId={editingId} error={error} form={form} formRef={formRef} handleSubmit={handleSubmit} isCorrectChoice={isCorrectChoice} isFill={isFill} saving={saving} setForm={setForm} updateChoice={updateChoice} />
      )}

      <div className="mt-4 space-y-2">
        {shown.map(({ q, i }) => (
          <div
            key={q._id}
            className={cn("rounded-2xl bg-white p-4 shadow-elevation-1 ring-1", q._id === editingId ? "ring-2 ring-primary" : "ring-slate-100")}
          >
            <div className="flex flex-wrap items-start gap-3 sm:flex-nowrap">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 font-bold text-slate-500">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="whitespace-pre-line font-semibold text-slate-800">{q.text}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-secondary/10 px-2 py-0.5 text-sm font-semibold text-secondary">{TYPE_LABELS[q.type]}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-sm font-semibold text-slate-500">{DIFFICULTY_LABEL[q.difficulty]}</span>
                  {!q.explanation && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-sm font-semibold text-amber-700">Chưa có giải thích</span>}
                </div>
                {q.imageUrl && <img src={q.imageUrl} alt="" className="mt-2 max-h-24 rounded-lg object-contain" />}
                {FILL_TYPES.includes(q.type) ? (
                  <p className="mt-2 flex items-center gap-1.5 font-semibold text-green-700">
                    <CheckCircle2 className="h-4 w-4 shrink-0" /> Đáp án: {q.correctText}
                  </p>
                ) : (
                  <ul className="mt-2 grid grid-cols-1 gap-x-4 gap-y-0.5 text-slate-600 sm:grid-cols-2">
                    {q.choices.map((choice, ci) => (
                      <li key={ci} className={cn("flex items-center gap-1.5", isRight(q, ci) && "font-semibold text-green-700")}>
                        {isRight(q, ci) ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <span className="w-4 text-center text-slate-400">{"ABCD"[ci]}</span>}
                        {choice}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="ml-auto flex shrink-0 gap-1">
                <IconButton title="AI gợi ý 3 câu tương tự" disabled={generating} onClick={() => handleGenerate(q._id)}>
                  <Sparkles className="h-4 w-4" />
                </IconButton>
                <IconButton title="Sửa câu hỏi" onClick={() => startEdit(q)}>
                  <Pencil className="h-4 w-4" />
                </IconButton>
                <IconButton title="Xoá câu hỏi" tone="danger" onClick={() => handleDelete(q)}>
                  <Trash2 className="h-4 w-4" />
                </IconButton>
              </div>
            </div>
          </div>
        ))}
        {questions.length === 0 && (
          <Card className="text-center text-slate-500">Bài học này chưa có câu hỏi. Bấm "Thêm câu hỏi" hoặc dùng AI để soạn nhanh.</Card>
        )}
      </div>
      {showImport && (
        <QuestionImportDialog
          lessonId={lessonId}
          lessonTitle={lesson?.title}
          onClose={() => setShowImport(false)}
          onImported={() => loadQuestions()}
        />
      )}
    </AdminPage>
  );
}
