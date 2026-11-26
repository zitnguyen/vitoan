import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronRight, Eye, Loader2, Shuffle } from "lucide-react";
import { adminStatsService, gradeService, subjectService } from "../../api/services";
import Button from "../ui/Button.jsx";
import Spinner from "../ui/Spinner.jsx";
import { Card, Field, inputClass } from "./adminUi.jsx";
import { cn } from "../../lib/utils";

const LETTERS = ["A", "B", "C", "D"];
const DIFF_CLS = { "Dễ": "bg-emerald-100 text-emerald-700", "Trung bình": "bg-amber-100 text-amber-700", "Khó": "bg-rose-100 text-rose-700" };

function Toggle({ on, onChange, disabled, title }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      title={title}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cn("relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50", on ? "bg-primary" : "bg-slate-300")}
    >
      <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition", on ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}

// Câu hỏi của một bài: bật/tắt từng câu cho đấu trường.
function LessonQuestions({ lessonId, onChanged }) {
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState("");
  useEffect(() => {
    adminStatsService.arenaPoolQuestions(lessonId).then((r) => setList(r.data));
  }, [lessonId]);
  if (!list) return <div className="py-4 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-slate-400" /></div>;
  if (!list.length) return <p className="py-3 text-sm text-slate-400">Bài này chưa có câu hỏi.</p>;

  async function toggle(q) {
    setBusy(q._id);
    try {
      await adminStatsService.setArenaQuestion(q._id, !q.arenaExcluded);
      setList((l) => l.map((x) => (x._id === q._id ? { ...x, arenaExcluded: !x.arenaExcluded } : x)));
      onChanged();
    } finally {
      setBusy("");
    }
  }

  return (
    <ul className="divide-y divide-slate-100">
      {list.map((q, i) => {
        const usable = q.typeOk && !q.arenaExcluded;
        return (
          <li key={q._id} className={cn("flex items-start gap-3 py-2.5", !usable && "opacity-60")}>
            <span className="mt-0.5 w-6 shrink-0 text-right text-xs font-bold text-slate-400">{i + 1}</span>
            {q.imageUrl ? <img src={q.imageUrl} alt="" className="h-10 w-14 shrink-0 rounded-md bg-slate-50 object-contain ring-1 ring-slate-100" /> : <span className="h-10 w-14 shrink-0" />}
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 whitespace-pre-line text-sm font-semibold text-slate-700">{q.text}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                <span className={cn("rounded-full px-2 py-0.5 font-bold", DIFF_CLS[q.difficultyLabel])}>{q.difficultyLabel}</span>
                {q.choices?.length ? <span className="truncate">Đáp án: {q.choices[q.correctIndex]}</span> : null}
                {!q.typeOk && <span className="font-semibold text-slate-500">· {q.reason}</span>}
              </p>
            </div>
            {q.typeOk ? (
              <Toggle on={!q.arenaExcluded} disabled={busy === q._id} onChange={() => toggle(q)} title={q.arenaExcluded ? "Đang loại khỏi đấu trường" : "Đang dùng cho đấu trường"} />
            ) : (
              <span className="shrink-0 text-xs font-bold text-slate-400">Không dùng</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// Tab "Câu hỏi đấu trường": chọn bài nào được lấy câu, loại từng câu, tỉ lệ độ khó của đề, xem thử một đề.
export default function ArenaQuestionPool({ config, onConfigSaved }) {
  const [grades, setGrades] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [grade, setGrade] = useState("");
  const [subject, setSubject] = useState("");
  const [data, setData] = useState(null);
  const [open, setOpen] = useState({});
  const [busy, setBusy] = useState(false);
  const [sample, setSample] = useState(null);
  const [sampleErr, setSampleErr] = useState("");
  const [mix, setMix] = useState({ mixEasy: config.mixEasy ?? 4, mixMedium: config.mixMedium ?? 4, mixHard: config.mixHard ?? 2, includeListening: !!config.includeListening });
  const [mixErr, setMixErr] = useState("");
  const [mixSaving, setMixSaving] = useState(false);

  useEffect(() => {
    Promise.all([gradeService.list(), subjectService.list()]).then(([g, s]) => {
      const gs = [...g.data].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      setGrades(gs);
      setSubjects(s.data);
      setGrade(gs[0]?._id || "");
      setSubject(s.data[0]?._id || "");
    });
  }, []);

  const load = () => {
    if (!grade || !subject) return;
    adminStatsService.arenaPool({ grade, subject }).then((r) => setData(r.data));
  };
  useEffect(() => {
    setData(null);
    setSample(null);
    setOpen({});
    load();
  }, [grade, subject]); // eslint-disable-line react-hooks/exhaustive-deps

  async function setLessons(ids, enabled) {
    setBusy(true);
    try {
      await adminStatsService.setArenaLessons(ids, enabled);
      load();
    } finally {
      setBusy(false);
    }
  }

  async function drawSample() {
    setSampleErr("");
    try {
      setSample((await adminStatsService.arenaSample({ grade, subject })).data);
    } catch (e) {
      setSample(null);
      setSampleErr(e.apiMessage || "Không tạo được đề thử");
    }
  }

  async function saveMix(e) {
    e.preventDefault();
    setMixErr("");
    setMixSaving(true);
    try {
      await adminStatsService.arenaConfig(mix);
      onConfigSaved?.();
      load();
    } catch (err) {
      setMixErr(err.apiMessage || "Không lưu được");
    } finally {
      setMixSaving(false);
    }
  }

  const mixSum = (Number(mix.mixEasy) || 0) + (Number(mix.mixMedium) || 0) + (Number(mix.mixHard) || 0);

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <div className="space-y-5">
        <Card>
          <h2 className="font-display text-lg font-bold text-slate-800">Câu hỏi được lấy từ đâu?</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
            <li>Từ câu hỏi trong các <b>bài học đã xuất bản</b> cùng lớp và cùng môn với học sinh.</li>
            <li>Chỉ lấy câu trắc nghiệm và Đúng/Sai (thi tính giờ 20 giây/câu). Câu điền và chọn nhiều không dùng.</li>
            <li>Bài nào tắt thì không lấy. Câu nào bị loại riêng thì không lấy.</li>
            <li>Mỗi lượt bốc ngẫu nhiên 10 câu theo tỉ lệ độ khó bên dưới, xếp từ dễ đến khó. Câu trùng nội dung chỉ lấy một lần.</li>
            <li>Sửa nội dung câu hỏi ở <Link to="/admin/bai-hoc" className="font-bold text-primary hover:underline">Bài học → Câu hỏi</Link>, đấu trường dùng ngay bản mới.</li>
          </ul>
        </Card>

        <Card>
          <h2 className="mb-3 font-display text-lg font-bold text-slate-800">Cấu trúc một đề (10 câu)</h2>
          <form onSubmit={saveMix} className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {[
                ["mixEasy", "Dễ"],
                ["mixMedium", "Trung bình"],
                ["mixHard", "Khó"],
              ].map(([k, l]) => (
                <Field key={k} label={l}>
                  <input type="number" min={0} max={10} value={mix[k]} onChange={(e) => setMix((m) => ({ ...m, [k]: e.target.value === "" ? "" : Number(e.target.value) }))} className={inputClass} />
                </Field>
              ))}
            </div>
            <p className={cn("text-xs font-semibold", mixSum === 10 ? "text-slate-400" : "text-rose-600")}>Tổng: {mixSum}/10 câu. Mức nào không đủ câu thì hệ thống tự bù bằng câu mức khác.</p>
            <label className="flex cursor-pointer items-center gap-3">
              <input type="checkbox" checked={mix.includeListening} onChange={(e) => setMix((m) => ({ ...m, includeListening: e.target.checked }))} className="h-5 w-5 accent-primary" />
              <span className="text-sm font-semibold text-slate-700">Dùng cả câu “nghe rồi chọn”</span>
            </label>
            {mixErr && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600">{mixErr}</p>}
            <Button type="submit" disabled={mixSaving || mixSum !== 10} className="w-full">{mixSaving ? "Đang lưu…" : "Lưu cấu trúc đề"}</Button>
          </form>
        </Card>
      </div>

      <div className="min-w-0 space-y-5">
        <Card>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Lớp">
              <select value={grade} onChange={(e) => setGrade(e.target.value)} className={cn(inputClass, "w-36")}>
                {grades.map((g) => <option key={g._id} value={g._id}>{g.name}</option>)}
              </select>
            </Field>
            <Field label="Môn">
              <select value={subject} onChange={(e) => setSubject(e.target.value)} className={cn(inputClass, "w-40")}>
                {subjects.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </Field>
            <div className="ml-auto flex gap-2">
              <Button variant="outline" onClick={drawSample} disabled={!data?.enough}>
                <Shuffle className="mr-1.5 h-4 w-4" /> Bốc thử một đề
              </Button>
            </div>
          </div>
          {data && (
            <div className={cn("mt-4 rounded-xl px-4 py-3", data.enough ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700")}>
              <p className="font-bold">
                Kho đấu trường: {data.pool.total} câu{" "}
                <span className="font-semibold">({data.pool.easy} dễ · {data.pool.medium} trung bình · {data.pool.hard} khó)</span>
              </p>
              <p className="text-sm">
                {data.enough
                  ? `Đủ để tạo đề. Đề hiện lấy ${data.mix.easy} dễ, ${data.mix.medium} trung bình, ${data.mix.hard} khó.`
                  : "Chưa đủ 10 câu — học sinh lớp này sẽ không vào thi được môn này. Hãy bật thêm bài hoặc thêm câu hỏi."}
              </p>
            </div>
          )}
          {sampleErr && <p className="mt-3 text-sm font-semibold text-rose-600">{sampleErr}</p>}
        </Card>

        {sample && (
          <Card>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-800">Đề thử (bốc ngẫu nhiên như khi học sinh vào thi)</h3>
              <button type="button" onClick={() => setSample(null)} className="text-sm font-bold text-slate-400 hover:text-slate-600">Đóng</button>
            </div>
            <ol className="space-y-2">
              {sample.map((q, i) => (
                <li key={q._id} className="flex items-start gap-3 rounded-xl bg-slate-50 p-3">
                  <span className="w-6 shrink-0 text-right font-black text-slate-400">{i + 1}</span>
                  {q.imageUrl && <img src={q.imageUrl} alt="" className="h-14 w-20 shrink-0 rounded-md bg-white object-contain" />}
                  <div className="min-w-0 flex-1">
                    <p className="whitespace-pre-line text-sm font-semibold text-slate-800">{q.text}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {q.choices.map((c, j) => (
                        <span key={j} className={cn("mr-3", j === q.correctIndex && "font-bold text-emerald-700")}>{LETTERS[j]}. {c}</span>
                      ))}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      <span className={cn("mr-2 rounded-full px-2 py-0.5 font-bold", DIFF_CLS[q.difficultyLabel])}>{q.difficultyLabel}</span>
                      {q.lesson}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        )}

        {!data ? (
          <div className="flex justify-center py-10"><Spinner /></div>
        ) : (
          data.groups.map((g) => {
            const enabledIds = g.lessons.filter((l) => l.arenaEnabled).map((l) => l._id);
            const usable = g.lessons.filter((l) => l.arenaEnabled && l.isPublished).reduce((t, l) => t + l.usable, 0);
            return (
              <Card key={g._id}>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <h3 className="min-w-0 flex-1 font-bold text-slate-800">
                    {g.title}
                    <span className="ml-2 text-sm font-semibold text-slate-400">{usable} câu dùng được</span>
                  </h3>
                  <button type="button" disabled={busy} onClick={() => setLessons(g.lessons.map((l) => l._id), true)} className="rounded-lg px-2.5 py-1 text-xs font-bold text-primary ring-1 ring-primary/30 hover:bg-primary/5 disabled:opacity-50">
                    Bật cả chủ đề
                  </button>
                  <button type="button" disabled={busy || !enabledIds.length} onClick={() => setLessons(enabledIds, false)} className="rounded-lg px-2.5 py-1 text-xs font-bold text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50 disabled:opacity-50">
                    Tắt cả chủ đề
                  </button>
                </div>
                <ul className="divide-y divide-slate-100">
                  {g.lessons.map((l) => (
                    <li key={l._id}>
                      <div className="flex items-center gap-3 py-2">
                        <button type="button" onClick={() => setOpen((o) => ({ ...o, [l._id]: !o[l._id] }))} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                          {open[l._id] ? <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" /> : <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />}
                          <span className={cn("truncate font-semibold", l.arenaEnabled && l.isPublished ? "text-slate-700" : "text-slate-400")}>{l.title}</span>
                          {!l.isPublished && <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-500">chưa xuất bản</span>}
                        </button>
                        <span className="hidden shrink-0 text-xs font-semibold text-slate-400 sm:block">
                          {l.usable}/{l.total} câu{l.excluded ? ` · loại ${l.excluded}` : ""}
                        </span>
                        <Link to={`/admin/bai-hoc/${l._id}/cau-hoi`} title="Mở câu hỏi của bài" className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-primary">
                          <Eye className="h-4 w-4" />
                        </Link>
                        <Toggle on={l.arenaEnabled} disabled={busy} onChange={(v) => setLessons([l._id], v)} title={l.arenaEnabled ? "Đang dùng cho đấu trường" : "Đang tắt"} />
                      </div>
                      {open[l._id] && (
                        <div className="mb-2 ml-6 rounded-xl bg-slate-50/70 px-3">
                          <LessonQuestions lessonId={l._id} onChanged={load} />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
