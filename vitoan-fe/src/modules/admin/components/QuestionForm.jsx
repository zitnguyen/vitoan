import { X, CheckCircle2 } from "lucide-react";
import Button from "../../../components/ui/Button.jsx";
import ImageUploadField from "./ImageUploadField.jsx";
import ChoiceImageControl from "./ChoiceImageControl.jsx";
import { Field, IconButton, inputClass } from "./adminUi.jsx";
import { cn } from "../../../lib/utils";
import { TYPE_LABELS, DIFFICULTY_LABEL, LISTEN_TYPES } from "./questionShared.js";

export default function QuestionForm({ changeType, closeForm, editingId, error, form, formRef, handleSubmit, isCorrectChoice, isFill, saving, setForm, updateChoice }) {
  return (
    <form ref={formRef} onSubmit={handleSubmit} className="mt-4 space-y-4 rounded-2xl bg-white p-5 shadow-elevation-2 ring-2 ring-primary/30">
      <div className="flex items-center justify-between">
        <p className="font-display text-h3 text-slate-800">{editingId ? "Sửa câu hỏi" : "Câu hỏi mới"}</p>
        <IconButton title="Đóng" onClick={closeForm}>
          <X className="h-4 w-4" />
        </IconButton>
      </div>

      <div className="grid gap-4 md:grid-cols-[1fr_200px]">
        <Field label="Dạng câu hỏi">
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(TYPE_LABELS).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => changeType(value)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-sm font-bold ring-1 transition",
                  form.type === value ? "bg-primary text-white ring-primary" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Độ khó">
          <select className={inputClass} value={form.difficulty} onChange={(e) => setForm((f) => ({ ...f, difficulty: e.target.value }))}>
            {Object.entries(DIFFICULTY_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field
        label="Nội dung câu hỏi"
        required
        hint={isFill ? 'Gõ "___" (3 dấu gạch dưới) ở chỗ học sinh cần điền. VD: 5 + 2 = ___' : undefined}
      >
        <textarea
          className={cn(inputClass, "min-h-[80px]")}
          value={form.text}
          onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))}
          required
        />
      </Field>

      {LISTEN_TYPES.includes(form.type) && (
        <Field
          label="Câu đọc to cho học sinh nghe"
          hint={form.type === "listen_fill" ? "Gõ đầy đủ câu (kèm đáp án) để máy đọc cho bé nghe." : "Để trống thì máy đọc luôn nội dung câu hỏi."}
        >
          <textarea className={inputClass} value={form.audioText} onChange={(e) => setForm((f) => ({ ...f, audioText: e.target.value }))} />
        </Field>
      )}

      {isFill ? (
        <Field label="Đáp án đúng" required hint="Không phân biệt chữ hoa/thường khi chấm.">
          <input className={inputClass} value={form.correctText} onChange={(e) => setForm((f) => ({ ...f, correctText: e.target.value }))} required />
        </Field>
      ) : (
        <Field
          label={
            form.type === "multi_choice"
              ? "Các đáp án — bấm vào ô vuông để tích TẤT CẢ đáp án đúng (ít nhất 2)"
              : "Các đáp án — bấm vào vòng tròn để chọn đáp án đúng"
          }
        >
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {form.choices.map((choice, idx) => (
              <div
                key={idx}
                className={cn(
                  "flex items-center gap-2 rounded-xl border-2 p-1.5 pl-2",
                  isCorrectChoice(idx) ? "border-green-400 bg-green-50" : "border-slate-100"
                )}
              >
                <button
                  type="button"
                  onClick={() =>
                    setForm((f) =>
                      f.type === "multi_choice"
                        ? {
                            ...f,
                            correctIndexes: f.correctIndexes.includes(idx)
                              ? f.correctIndexes.filter((i) => i !== idx)
                              : [...f.correctIndexes, idx].sort(),
                          }
                        : { ...f, correctIndex: idx }
                    )
                  }
                  title="Chọn làm đáp án đúng"
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center border-2 font-bold",
                    form.type === "multi_choice" ? "rounded-lg" : "rounded-full",
                    isCorrectChoice(idx) ? "border-green-500 bg-green-500 text-white" : "border-slate-300 text-slate-500"
                  )}
                >
                  {isCorrectChoice(idx) ? <CheckCircle2 className="h-5 w-5" /> : "ABCD"[idx]}
                </button>
                <div className="min-w-0 flex-1">
                  <input
                    className={inputClass}
                    value={choice}
                    onChange={(e) => updateChoice(idx, e.target.value)}
                    readOnly={form.type === "true_false"}
                    placeholder={`Đáp án ${"ABCD"[idx]}`}
                    required
                  />
                  {form.type !== "true_false" && (
                    <ChoiceImageControl
                      value={form.choiceImages?.[idx] || ""}
                      onChange={(url) =>
                        setForm((f) => {
                          const imgs = [...(f.choiceImages || []), "", "", "", ""].slice(0, f.choices.length);
                          imgs[idx] = url;
                          return { ...f, choiceImages: imgs };
                        })
                      }
                      choiceText={choice}
                      questionText={form.text}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </Field>
      )}

      <Field label="Giải thích" hint="Hiện cho học sinh khi trả lời sai.">
        <input className={inputClass} value={form.explanation} onChange={(e) => setForm((f) => ({ ...f, explanation: e.target.value }))} />
      </Field>

      <ImageUploadField
        label="Ảnh minh hoạ (không bắt buộc)"
        value={form.imageUrl}
        onChange={(url) => setForm((f) => ({ ...f, imageUrl: url }))}
        inputClass={inputClass}
      />

      {error && <p className="rounded-xl bg-red-50 px-4 py-2.5 font-semibold text-red-600">{error}</p>}
      <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
        <Button type="submit" disabled={saving}>
          {saving ? "Đang lưu..." : editingId ? "Lưu thay đổi" : "Lưu câu hỏi"}
        </Button>
        {!editingId && (
          <Button type="button" variant="outline" disabled={saving} onClick={(e) => handleSubmit(e, true)}>
            Lưu & thêm câu tiếp
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={closeForm}>
          Huỷ
        </Button>
      </div>
    </form>
  );
}
