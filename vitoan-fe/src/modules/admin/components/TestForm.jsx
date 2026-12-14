import { X, Plus, Minus } from "lucide-react";
import Button from "../../../components/ui/Button.jsx";
import CustomQuestionPanel from "./CustomQuestionPanel.jsx";
import Spinner from "../../../components/ui/Spinner.jsx";
import { inputClass, QuestionDetail } from "./testShared.jsx";

export default function TestForm({ chapters, copyFromTest, customs, editingId, error, form, grades, handleSubmit, loadingPool, openDetail, perLessonN, pickPerLesson, pickRandom, questionPool, resetForm, setCustoms, setForm, setOpenDetail, setPerLessonN, subjects, tests, toggleAllInLesson, toggleQuestion }) {
  return (
    <form
      onSubmit={handleSubmit}
      className="mt-6 space-y-3 rounded-2xl bg-white p-6 shadow-elevation-1 ring-1 ring-slate-100"
    >
      <p className="font-display text-lg font-bold text-slate-800">{editingId ? "Sửa bài kiểm tra" : "Thêm bài kiểm tra"}</p>
      {editingId && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-700">
          Môn, lớp, loại đề và chủ đề/học kỳ đã cố định, không đổi được khi sửa. Muốn đổi hãy tạo đề mới.
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-caption font-semibold text-slate-500">1. Môn học</span>
          <select
            className={`${inputClass} mt-1`}
            value={form.subject}
            onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value, chapter: "", questions: [] }))}
            required
            disabled={!!editingId}
          >
            <option value="">-- Chọn môn --</option>
            {subjects.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-caption font-semibold text-slate-500">2. Lớp</span>
          <select
            className={`${inputClass} mt-1`}
            value={form.grade}
            onChange={(e) => setForm((f) => ({ ...f, grade: e.target.value, chapter: "", questions: [] }))}
            required
            disabled={!!editingId}
          >
            <option value="">-- Chọn lớp --</option>
            {grades.map((g) => (
              <option key={g._id} value={g._id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-caption font-semibold text-slate-500">3. Loại bài kiểm tra</span>
          <select
            className={`${inputClass} mt-1`}
            value={form.testType}
            onChange={(e) => setForm((f) => ({ ...f, testType: e.target.value, chapter: "", questions: [] }))}
            disabled={!!editingId}
          >
            <option value="topic">Theo chủ đề</option>
            <option value="midterm">Giữa kỳ</option>
            <option value="final">Cuối kỳ</option>
          </select>
        </label>
        {form.testType === "topic" ? (
        <label className="block">
          <span className="text-caption font-semibold text-slate-500">4. Chủ đề</span>
            <select
              className={`${inputClass} mt-1`}
              value={form.chapter}
              onChange={(e) => setForm((f) => ({ ...f, chapter: e.target.value, questions: [] }))}
              disabled={!form.subject || !form.grade || !!editingId}
              required
            >
              <option value="">{form.subject && form.grade ? "-- Chọn chủ đề --" : "Chọn môn & lớp trước"}</option>
              {chapters.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.title}
                </option>
              ))}
            </select>
        </label>
        ) : (
        <label className="block">
          <span className="text-caption font-semibold text-slate-500">4. Học kỳ</span>
            <select
              className={`${inputClass} mt-1`}
              value={form.semester}
              onChange={(e) => setForm((f) => ({ ...f, semester: Number(e.target.value) }))}
              disabled={!!editingId}
            >
              <option value={1}>Học kỳ 1</option>
              <option value={2}>Học kỳ 2</option>
            </select>
        </label>
        )}
        <label className="block sm:col-span-2">
          <span className="text-caption font-semibold text-slate-500">5. Tên bài kiểm tra</span>
          <input
            className={`${inputClass} mt-1`}
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            required
          />
        </label>
        <label className="block">
          <span className="text-caption font-semibold text-slate-500">Mức độ</span>
          <select
            className={`${inputClass} mt-1`}
            value={form.level}
            onChange={(e) => setForm((f) => ({ ...f, level: e.target.value }))}
          >
            <option value="easy">Dễ</option>
            <option value="medium">Trung bình</option>
            <option value="hard">Khó</option>
          </select>
        </label>
        <label className="block">
          <span className="text-caption font-semibold text-slate-500">Thời gian làm bài (phút, 0 = không giới hạn)</span>
          <input
            type="number"
            min={0}
            className={`${inputClass} mt-1`}
            value={Math.round(form.timeLimitSeconds / 60)}
            onChange={(e) => setForm((f) => ({ ...f, timeLimitSeconds: Math.max(0, Number(e.target.value)) * 60 }))}
          />
        </label>
      </div>

      <CustomQuestionPanel
        customs={customs}
        onAdd={(q) => {
          setCustoms((c) => [...c, q]);
          setForm((f) => ({ ...f, questions: [...f.questions, q._id] }));
        }}
        onUpdate={(q) => setCustoms((c) => c.map((x) => (x._id === q._id ? q : x)))}
        onRemove={(id) => {
          setCustoms((c) => c.filter((x) => x._id !== id));
          setForm((f) => ({ ...f, questions: f.questions.filter((x) => x !== id) }));
        }}
      />

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-caption font-semibold text-slate-500">
            6. Chọn câu hỏi cho bài kiểm tra ({form.questions.length} đã chọn)
          </p>
          <select
            value=""
            onChange={(e) => copyFromTest(e.target.value)}
            className="rounded-full border border-slate-200 px-3 py-1 text-sm text-slate-600"
          >
            <option value="">+ Thêm câu từ bài kiểm tra có sẵn…</option>
            {tests
              .filter((t) => t._id !== editingId && (!form.subject || t.subject?._id === form.subject) && (!form.grade || t.grade?._id === form.grade))
              .map((t) => (
                <option key={t._id} value={t._id}>
                  {t.title} ({t.questionCount} câu)
                </option>
              ))}
          </select>
          {questionPool.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-sm">
              <span className="text-slate-400">Chọn nhanh ngẫu nhiên:</span>
              {[10, 15, 20].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => pickRandom(n)}
                  className="rounded-full bg-slate-100 px-2.5 py-1 font-bold text-slate-600 hover:bg-primary/10 hover:text-primary"
                >
                  {n} câu
                </button>
              ))}
              <span className="ml-2 text-slate-400">Mỗi bài</span>
              <input
                type="number"
                min="1"
                value={perLessonN}
                onChange={(e) => setPerLessonN(Math.max(1, Number(e.target.value) || 1))}
                className="w-14 rounded-lg border border-slate-200 px-2 py-1 text-center text-sm"
              />
              <button
                type="button"
                onClick={() => pickPerLesson(perLessonN)}
                className="rounded-full bg-slate-100 px-2.5 py-1 font-bold text-slate-600 hover:bg-primary/10 hover:text-primary"
              >
                câu ngẫu nhiên
              </button>
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, questions: [] }))}
                className="rounded-full px-2.5 py-1 font-bold text-slate-400 hover:text-red-500"
              >
                Bỏ chọn hết
              </button>
            </div>
          )}
        </div>
        {loadingPool ? (
          <div className="mt-2 flex justify-center py-4">
            <Spinner />
          </div>
        ) : questionPool.length === 0 ? (
          <p className="mt-2 text-caption text-slate-400">Chọn môn, lớp và chủ đề (hoặc học kỳ) ở trên để hiện danh sách câu hỏi.</p>
        ) : (
          <div className="mt-2 max-h-80 space-y-4 overflow-y-auto rounded-xl border border-slate-100 p-3">
            {questionPool.map(({ lesson, questions }) => {
              const allChecked = questions.every((q) => form.questions.includes(q._id));
              return (
                <div key={lesson._id}>
                  <label className="flex items-center gap-2 text-sm font-bold text-slate-700">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-primary"
                      checked={allChecked}
                      onChange={(e) => toggleAllInLesson(questions, e.target.checked)}
                    />
                    {lesson.title}
                    <span className="font-normal text-slate-400">({questions.length} câu)</span>
                    <button
                      type="button"
                      onClick={() => pickPerLesson(perLessonN, lesson._id)}
                      className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-500 hover:bg-primary/10 hover:text-primary"
                    >
                      Lấy ngẫu nhiên {perLessonN} câu
                    </button>
                  </label>
                  <div className="mt-1 ml-6 space-y-1">
                    {questions.map((q, idx) => (
                      <div key={q._id} className="text-sm text-slate-600">
                        <div className="flex items-start gap-2">
                          <input
                            type="checkbox"
                            className="mt-1 h-4 w-4 shrink-0 accent-primary"
                            checked={form.questions.includes(q._id)}
                            onChange={() => toggleQuestion(q._id)}
                          />
                          <span className="flex-1">
                            {idx + 1}. {q.text}
                          </span>
                          <button
                            type="button"
                            title={openDetail[q._id] ? "Thu gọn chi tiết" : "Xem chi tiết câu hỏi"}
                            onClick={() => setOpenDetail((o) => ({ ...o, [q._id]: !o[q._id] }))}
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-500 hover:bg-primary/10 hover:text-primary"
                          >
                            {openDetail[q._id] ? <Minus className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                          </button>
                        </div>
                        {openDetail[q._id] && <QuestionDetail q={q} />}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {error && <p className="text-caption text-red-600">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit">{editingId ? "Cập nhật" : "Thêm bài kiểm tra"}</Button>
        <Button type="button" variant="outline" onClick={resetForm}>
          <X className="h-4 w-4" /> Hủy
        </Button>
      </div>
    </form>
  );
}
