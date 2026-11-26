import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import ArenaQuestionPool from "../../components/admin/ArenaQuestionPool.jsx";
import { adminStatsService } from "../../api/services";
import Button from "../../components/ui/Button.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import { AdminHeader, Card, Field, StatusChip, adminPageClass, inputClass } from "../../components/admin/adminUi.jsx";
import { useDialog } from "../../context/DialogContext.jsx";
import { cn } from "../../lib/utils";

const mmss = (s) => `${Math.floor((s || 0) / 60)}:${String((s || 0) % 60).padStart(2, "0")}`;
const fmt = (d) => new Date(d).toLocaleString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const MEDAL = ["bg-amber-100 text-amber-700", "bg-slate-200 text-slate-700", "bg-orange-100 text-orange-700"];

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

// Quản lý Đấu trường: lịch + cấu hình giải đấu tuần, luật thách đấu, bảng xếp hạng tạm thời từng lớp, lịch sử trao giải.
export default function AdminArenaPage() {
  const dialog = useDialog();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "cau-hoi" ? "cau-hoi" : "giai";
  const [d, setD] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [settling, setSettling] = useState(false);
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
        weeklyEnabled: c.weeklyEnabled,
        weeklyRewards: [...c.weeklyRewards],
        weeklyMinRuns: c.weeklyMinRuns,
      });
    });
  useEffect(() => {
    load();
  }, []);

  if (!d || !form) return <div className="flex justify-center py-20"><Spinner /></div>;
  const ch = d.challenges;
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const setReward = (i) => (v) => setForm((f) => ({ ...f, weeklyRewards: f.weeklyRewards.map((x, j) => (j === i ? v : x)) }));

  async function save(e) {
    e.preventDefault();
    setError("");
    if (!form.weeklyEnabled && d.config.weeklyEnabled) {
      const ok = await dialog.confirm({ message: "Tắt giải đấu tuần? Tuần nào kết thúc trong lúc tắt sẽ không trao thưởng.", confirmText: "Tắt giải" });
      if (!ok) return;
    }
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

  async function settleNow() {
    const ok = await dialog.confirm({ message: "Chốt giải tuần trước cho các lớp chưa chốt? Lớp nào đã chốt rồi sẽ không bị trao thưởng lần nữa.", confirmText: "Chốt ngay" });
    if (!ok) return;
    setSettling(true);
    try {
      await adminStatsService.arenaSettle();
      await load();
    } catch (err) {
      setError(err.apiMessage || "Không chốt được");
    } finally {
      setSettling(false);
    }
  }

  return (
    <div className={adminPageClass}>
      <AdminHeader title="Đấu trường" subtitle="Lịch và phần thưởng giải đấu tuần, luật thách đấu, nguồn câu hỏi của đề thi." />

      <div className="mb-5 flex gap-1 border-b border-slate-200">
        {[
          ["giai", "Giải đấu & luật chơi"],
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

      {/* Lịch giải đấu tuần */}
      <Card className="mb-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold text-slate-800">Giải đấu tuần {d.week.label}</h2>
              {d.config.weeklyEnabled ? <StatusChip ok>Đang diễn ra</StatusChip> : <StatusChip warn>Đang tắt</StatusChip>}
            </div>
            <ul className="mt-2 space-y-1 text-slate-600">
              <li>Bắt đầu: <b>{fmt(d.week.startsAt)}</b> · Kết thúc: <b>{fmt(new Date(new Date(d.week.endsAt).getTime() - 60000))}</b></li>
              <li>Mỗi tuần tự mở lại từ 0 giờ thứ Hai (giờ Việt Nam). Hệ thống tự chốt và cộng thưởng ngay sau khi tuần kết thúc (kiểm tra 5 phút một lần).</li>
              <li>
                Mỗi <b>lớp</b> và mỗi <b>môn</b> xếp hạng riêng theo lượt tốt nhất (nhiều câu đúng hơn, bằng nhau thì nhanh hơn). Top 3 nhận{" "}
                <b>{d.config.weeklyRewards.join(" / ")}</b> điểm thưởng{d.config.weeklyMinRuns > 1 ? `, cần thi ít nhất ${d.config.weeklyMinRuns} lượt trong tuần` : ""}.
              </li>
            </ul>
          </div>
          <Button variant="outline" onClick={settleNow} disabled={settling}>{settling ? "Đang chốt…" : "Chốt giải tuần trước ngay"}</Button>
        </div>
      </Card>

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
              <legend className="mb-1 text-xs font-black uppercase tracking-wider text-slate-400">Thách đấu bạn</legend>
              <NumberField label="Thời hạn nhận lời" hint="Tính từ lúc người thách chơi xong. Hết hạn lời mời tự đóng." value={form.challengeHours} onChange={set("challengeHours")} min={1} max={72} suffix="giờ" />
              <NumberField label="Thời gian chơi sau khi nhận lời" hint="Không chơi xong trong thời gian này thì tính thua." value={form.playMinutes} onChange={set("playMinutes")} min={5} max={60} suffix="phút" />
              <NumberField label="Số lời mời đang chờ tối đa / học sinh" value={form.maxPending} onChange={set("maxPending")} min={1} max={10} suffix="lời mời" />
              <NumberField label="Bị từ chối thì chờ mới mời lại" hint="0 = mời lại ngay được." value={form.declineCooldownHours} onChange={set("declineCooldownHours")} min={0} max={72} suffix="giờ" />
            </fieldset>
            <fieldset className="space-y-3">
              <legend className="mb-1 text-xs font-black uppercase tracking-wider text-slate-400">Điểm thưởng</legend>
              <NumberField label="Số lượt mỗi ngày được đổi ra điểm thưởng" hint="Các lượt sau vẫn tính điểm xếp hạng, chỉ không cộng điểm thưởng (chống cày)." value={form.dailyPaidRuns} onChange={set("dailyPaidRuns")} min={0} max={50} suffix="lượt" />
            </fieldset>
            <fieldset className="space-y-3">
              <legend className="mb-1 text-xs font-black uppercase tracking-wider text-slate-400">Giải đấu tuần</legend>
              <label className="flex cursor-pointer items-center gap-3">
                <input type="checkbox" checked={form.weeklyEnabled} onChange={(e) => set("weeklyEnabled")(e.target.checked)} className="h-5 w-5 accent-primary" />
                <span className="font-semibold text-slate-700">Tổ chức giải đấu tuần</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {["Hạng 1", "Hạng 2", "Hạng 3"].map((l, i) => (
                  <Field key={l} label={l}>
                    <input type="number" min={0} max={5000} value={form.weeklyRewards[i]} onChange={(e) => setReward(i)(e.target.value === "" ? "" : Number(e.target.value))} className={inputClass} disabled={!form.weeklyEnabled} />
                  </Field>
                ))}
              </div>
              <NumberField label="Số lượt tối thiểu trong tuần để được xét giải" value={form.weeklyMinRuns} onChange={set("weeklyMinRuns")} min={1} max={20} suffix="lượt" />
            </fieldset>
            {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600">{error}</p>}
            <Button type="submit" disabled={saving} className="w-full">{saving ? "Đang lưu…" : "Lưu cấu hình"}</Button>
          </form>
        </Card>

        <div className="min-w-0 space-y-5">
          {/* Bảng xếp hạng tạm thời */}
          <Card>
            <h2 className="mb-1 font-display text-lg font-bold text-slate-800">Xếp hạng tạm thời tuần này</h2>
            <p className="mb-3 text-sm text-slate-500">Đúng cách tính sẽ dùng khi chốt giải. Còn thay đổi đến hết Chủ nhật.</p>
            {d.standings.length === 0 ? (
              <p className="text-slate-400">Tuần này chưa lớp nào thi đấu.</p>
            ) : (
              <div className="grid gap-3 lg:grid-cols-2">
                {d.standings.map((b) => (
                  <div key={`${b.grade}-${b.subject}`} className="rounded-xl bg-slate-50 p-3">
                    <p className="font-bold text-slate-800">{b.grade} · {b.subject}</p>
                    <p className="mb-2 text-xs font-semibold text-slate-400">{b.players} bạn tham gia{b.eligible !== b.players ? ` · ${b.eligible} đủ điều kiện` : ""}</p>
                    <ol className="space-y-1">
                      {b.top.map((t) => (
                        <li key={t.rank} className="flex items-center gap-2 text-sm">
                          <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-black", MEDAL[t.rank - 1])}>{t.rank}</span>
                          <span className="min-w-0 flex-1 truncate font-semibold text-slate-700">{t.name}</span>
                          <span className="text-slate-500">{t.score}/{t.totalQuestions} · {mmss(t.durationSeconds)}</span>
                          <span className="w-12 text-right font-bold text-amber-600">+{t.reward}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Lịch sử trao giải */}
          <Card>
            <h2 className="mb-3 font-display text-lg font-bold text-slate-800">Lịch sử trao giải</h2>
            {d.history.length === 0 ? (
              <p className="text-slate-400">Chưa chốt giải tuần nào.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {d.history.map((h) => (
                  <li key={h._id} className="py-3">
                    <p className="font-semibold text-slate-800">
                      Tuần {h.label} · {h.grade}
                      <span className="ml-2 text-xs font-semibold text-slate-400">chốt {new Date(h.settledAt).toLocaleString("vi-VN")}</span>
                    </p>
                    {h.skipped ? (
                      <p className="text-sm text-slate-400">Giải đang tắt, không trao thưởng.</p>
                    ) : h.winners.length === 0 ? (
                      <p className="text-sm text-slate-400">Không có bạn nào đủ điều kiện.</p>
                    ) : (
                      <p className="text-sm text-slate-600">
                        {h.winners.map((w) => `${w.subject} hạng ${w.rank}: ${w.name} (+${w.reward})`).join(" · ")}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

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
                          {c.live && <span className="ml-1 text-xs font-bold text-rose-500">trực tiếp</span>}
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
