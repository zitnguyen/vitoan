import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import ArenaQuestionPool from "../components/ArenaQuestionPool.jsx";
import { adminStatsService } from "../../../api/services";
import Button from "../../../components/ui/Button.jsx";
import Spinner from "../../../components/ui/Spinner.jsx";
import { AdminHeader, Card, Field, adminPageClass, inputClass } from "../components/adminUi.jsx";
import { useDialog } from "../../../context/DialogContext.jsx";
import { cn } from "../../../lib/utils";


function Stat({ label, value, hint }) {
  return (
    <Card className="text-center">
      <p className="font-display text-3xl font-black text-slate-800">{value}</p>
      <p className="text-sm font-semibold text-slate-500">{label}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-400">{hint}</p>}
    </Card>
  );
}

function NumberField({ label, hint, value, onChange, min, max, suffix }) {
  return (
    <Field label={label} hint={hint}>
      <div className="flex items-center gap-2">
        <input type="number" min={min} max={max} value={value} onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))} className={cn(inputClass, "w-28")} />
        {suffix && <span className="text-sm font-semibold text-slate-500">{suffix}</span>}
      </div>
    </Field>
  );
}

export default function AdminArenaPage() {
  const dialog = useDialog();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "cau-hoi" ? "cau-hoi" : "giai";
  const [d, setD] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = () =>
    adminStatsService.arena().then((r) => {
      setD(r.data);
      const c = r.data.config;
      setForm({
        challengeHours: c.challengeHours,
        playMinutes: c.playMinutes,
        maxPending: c.maxPending,
        declineCooldownHours: c.declineCooldownHours,
        dailyPaidRuns: c.dailyPaidRuns,
      });
    });
  useEffect(() => {
    load();
  }, []);

  if (!d || !form) return <div className="flex justify-center py-20"><Spinner /></div>;
  const ch = d.challenges;
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  async function save(e) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      await adminStatsService.arenaConfig(form);
      await load();
      await dialog.alert({ message: "Đã lưu cấu hình Đấu trường. Học sinh thấy thay đổi trong khoảng 30 giây." });
    } catch (err) {
      setError(err.apiMessage || "Không lưu được");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={adminPageClass}>
      <AdminHeader title="Đấu trường" subtitle="Luật thách đấu, điểm thưởng, nguồn câu hỏi của đề thi." />

      <div className="mb-5 flex gap-1 border-b border-slate-200">
        {[
          ["giai", "Luật chơi"],
          ["cau-hoi", "Câu hỏi đấu trường"],
        ].map(([k, l]) => (
          <button
            key={k}
            type="button"
            onClick={() => setParams(k === "giai" ? {} : { tab: k })}
            className={cn("-mb-px border-b-2 px-4 py-2.5 font-bold transition", tab === k ? "border-primary text-primary" : "border-transparent text-slate-500 hover:text-slate-800")}
          >
            {l}
          </button>
        ))}
      </div>

      {tab === "cau-hoi" ? (
        <ArenaQuestionPool config={d.config} onConfigSaved={load} />
      ) : (
      <>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Lượt thi (7 ngày)" value={d.runs7} />
        <Stat label="Người chơi (7 ngày)" value={d.players7} />
        <Stat label="Thách đấu có kết quả" value={ch.done || 0} />
        <Stat label="Lời mời đang chờ" value={(ch.open || 0) + (ch.accepted || 0)} hint={`${ch.declined || 0} bị từ chối · ${ch.expired || 0} hết hạn`} />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
        {/* Cấu hình */}
        <Card>
          <h2 className="mb-4 font-display text-lg font-bold text-slate-800">Cấu hình</h2>
          <form onSubmit={save} className="space-y-5">
            <fieldset className="space-y-3">
              <legend className="mb-1 text-xs font-black uppercase tracking-wider text-slate-400">Đấu thách đấu</legend>
              <NumberField label="Thời hạn nhận lời" hint="Tính từ lúc người thách chơi xong. Hết hạn lời mời tự đóng." value={form.challengeHours} onChange={set("challengeHours")} min={1} max={72} suffix="giờ" />
              <NumberField label="Thời gian chơi sau khi nhận lời" hint="Không chơi xong trong thời gian này thì tính thua." value={form.playMinutes} onChange={set("playMinutes")} min={5} max={60} suffix="phút" />
              <NumberField label="Số lời mời đang chờ tối đa / học sinh" value={form.maxPending} onChange={set("maxPending")} min={1} max={10} suffix="lời mời" />
              <NumberField label="Bị từ chối thì chờ mới mời lại" hint="0 = mời lại ngay được." value={form.declineCooldownHours} onChange={set("declineCooldownHours")} min={0} max={72} suffix="giờ" />
            </fieldset>
            <fieldset className="space-y-3">
              <legend className="mb-1 text-xs font-black uppercase tracking-wider text-slate-400">Điểm thưởng</legend>
              <NumberField label="Số lượt mỗi ngày được đổi ra điểm thưởng" hint="Các lượt sau vẫn tính điểm xếp hạng, chỉ không cộng điểm thưởng (chống cày)." value={form.dailyPaidRuns} onChange={set("dailyPaidRuns")} min={0} max={50} suffix="lượt" />
            </fieldset>
            {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600">{error}</p>}
            <Button type="submit" disabled={saving} className="w-full">{saving ? "Đang lưu…" : "Lưu cấu hình"}</Button>
          </form>
        </Card>

        <div className="min-w-0 space-y-5">
          {/* Thách đấu gần đây */}
          <Card>
            <h2 className="mb-3 font-display text-lg font-bold text-slate-800">Thách đấu gần đây</h2>
            {d.recent.length === 0 ? (
              <p className="text-slate-400">Chưa có thách đấu nào.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs font-black uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="py-2 pr-3">Trận</th>
                      <th className="py-2 pr-3">Lớp · Môn</th>
                      <th className="py-2 pr-3">Trạng thái</th>
                      <th className="py-2">Cập nhật</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {d.recent.map((c) => (
                      <tr key={c._id}>
                        <td className="py-2 pr-3 font-semibold text-slate-800">
                          {c.creator} – {c.opponent}
                          {c.live && <span className="ml-1 text-xs font-bold text-rose-500">trực tuyến</span>}
                        </td>
                        <td className="py-2 pr-3 text-slate-500">{c.grade} · {c.subject}</td>
                        <td className="py-2 pr-3 text-slate-600">
                          {c.statusLabel}
                          {c.winner && ` · ${c.winner === "Hoà" ? "hoà" : `thắng: ${c.winner}`}`}
                          {c.status === "open" && <span className="block text-xs text-slate-400">hết hạn {new Date(c.expiresAt).toLocaleString("vi-VN")}</span>}
                        </td>
                        <td className="py-2 text-slate-400">{new Date(c.updatedAt).toLocaleString("vi-VN")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </div>
      </>
      )}
    </div>
  );
}
