import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Target, Check } from "../../components/ui/icons.jsx";
import { missionService } from "../../api/services";
import { useAuth } from "../../context/AuthContext.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import { cn } from "../../lib/utils";
import PageHeader from "../../components/ui/PageHeader.jsx";
import { Img3D } from "../../lib/icons3d.jsx";
import CheckInCard from "./CheckInCard.jsx";
import LoadError from "../../components/ui/LoadError.jsx";
import Tabs from "../../components/ui/Tabs.jsx";

// Mỗi loại nhiệm vụ: hình 3D, đơn vị đếm (để "0/3" luôn nói rõ là 3 cái gì) và nơi bấm "Làm ngay" đưa tới.
const GOAL = {
  attempts_count: { icon: "pencil", unit: "lượt luyện tập", go: "learn" },
  lessons_completed: { icon: "books", unit: "bài học khác nhau", go: "learn" },
  perfect_score: { icon: "hundred", unit: "lần đạt điểm tuyệt đối", go: "learn" },
  correct_answers: { icon: "brain", unit: "câu đúng", go: "learn" },
  tests_completed: { icon: "clipboard", unit: "bài kiểm tra", go: "tests" },
  checkin_days: { icon: "calendar", unit: "ngày điểm danh", go: "checkin" },
};

const TABS = [
  { key: "daily", label: "Hằng ngày", reset: "Làm mới lúc 0 giờ mỗi ngày" },
  { key: "weekly", label: "Hằng tuần", reset: "Làm mới vào sáng thứ Hai" },
];

function GoButton({ kind, learnTo }) {
  const cls = "shrink-0 rounded-full bg-primary px-5 py-2 font-display text-sm font-black text-white shadow-[0_3px_0_0_#1d4ed8] transition hover:-translate-y-0.5";
  if (kind === "checkin") {
    return (
      <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className={cls}>
        Điểm danh
      </button>
    );
  }
  return (
    <Link to={kind === "tests" ? "/kiem-tra" : learnTo} className={cls}>
      Làm ngay
    </Link>
  );
}

function MissionCard({ mission, learnTo, claiming, onClaim }) {
  const g = GOAL[mission.goalType] || { icon: "target", unit: "", go: "learn" };
  const claimed = mission.claimed;
  const ready = !claimed && mission.progress >= mission.goalValue; // đủ điều kiện, chờ em bấm nhận
  const done = claimed || ready;
  const shown = Math.min(mission.progress, mission.goalValue);
  const left = mission.goalValue - shown;
  const percent = Math.min(100, Math.round((shown / mission.goalValue) * 100));

  return (
    <article className={cn("flex flex-col gap-3 rounded-[1.25rem] p-4 sm:p-5", claimed ? "bg-emerald-50 ring-1 ring-emerald-100" : ready ? "bg-amber-50 ring-2 ring-amber-300" : "bg-white shadow-elevation-1")}>
      <div className="flex items-start gap-3">
        <span className={cn("flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl", done ? "bg-white" : "bg-gradient-to-br from-violet-50 to-sky-50")}>
          <Img3D name={done ? "check" : g.icon} className="h-10 w-10" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg font-black leading-snug text-[#0b2340]">{mission.title}</p>
          <p className="text-sm font-semibold text-slate-500">{mission.description}</p>
        </div>
        <span className={cn("flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-sm font-extrabold", claimed ? "bg-emerald-100 text-emerald-700" : "bg-sky-50 text-sky-600")}>
          <Img3D name="gem" className="h-4 w-4" /> +{mission.rewardPoints}
        </span>
      </div>

      <div>
        <div className="h-2.5 overflow-clip rounded-full bg-slate-100">
          <div className={cn("h-full rounded-full transition-all duration-700", done ? "bg-emerald-400" : "bg-gradient-to-r from-primary to-sky-400")} style={{ width: `${percent}%` }} />
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-3">
          <p className="text-sm font-bold text-slate-500">
            <span className={cn("font-black", done ? "text-emerald-600" : "text-[#0b2340]")}>
              {shown}/{mission.goalValue}
            </span>{" "}
            {g.unit}
          </p>
          {claimed ? (
            <span className="flex items-center gap-1 text-sm font-extrabold text-emerald-600">
              <Check className="h-4 w-4" /> Đã nhận +{mission.rewardPoints} điểm
            </span>
          ) : ready ? (
            <span className="text-sm font-extrabold text-amber-600">Đã hoàn thành</span>
          ) : (
            <span className="text-sm font-extrabold text-amber-600">Còn {left}</span>
          )}
        </div>
      </div>

      {ready && (
        <div className="flex justify-end">
          <button type="button" disabled={claiming} onClick={() => onClaim(mission)} className="shrink-0 rounded-full bg-amber-400 px-5 py-2 font-display text-sm font-black text-white shadow-[0_3px_0_0_#d97706] transition hover:-translate-y-0.5 disabled:opacity-60">
            {claiming ? "Đang nhận..." : `Nhận thưởng +${mission.rewardPoints}`}
          </button>
        </div>
      )}
      {!done && (
        <div className="flex justify-end">
          <GoButton kind={g.go} learnTo={learnTo} />
        </div>
      )}
    </article>
  );
}

export default function MissionsPage() {
  const { user, refreshUser } = useAuth();
  const [missions, setMissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadFail, setLoadFail] = useState("");
  const [tab, setTab] = useState("daily");
  const [claimingId, setClaimingId] = useState("");
  const [claimError, setClaimError] = useState("");

  function load() {
    return missionService.list().then((res) => {
      setMissions(res.data);
      setLoading(false);
    });
  }

  useEffect(() => {
    load().catch((err) => setLoadFail(err.apiMessage || "Không thể tải dữ liệu"));
    // em vừa nhận thưởng ở bảng báo nhiệm vụ → cập nhật danh sách
    const reload = () => load().catch(() => {});
    window.addEventListener("missions-claimed", reload);
    return () => window.removeEventListener("missions-claimed", reload);
  }, []);

  async function claim(mission) {
    setClaimingId(mission._id);
    setClaimError("");
    try {
      await missionService.claim(mission._id);
      await refreshUser().catch(() => {}); // cập nhật số điểm trên thanh đầu trang
      await load();
    } catch (err) {
      setClaimError(err.apiMessage || "Chưa nhận được, em thử lại nhé");
      await load().catch(() => {});
    } finally {
      setClaimingId("");
    }
  }

  const learnTo = user?.grade?.slug ? `/lop/${user.grade.slug}/toan` : "/chon-lop";
  const isClaimed = (m) => m.claimed;
  const isReady = (m) => !m.claimed && m.progress >= m.goalValue;

  // Nhiệm vụ chưa xong lên trước, nhiệm vụ đã nhận xuống cuối.
  const byTab = useMemo(() => {
    const out = {};
    for (const t of TABS) {
      const list = missions.filter((m) => m.type === t.key);
      // chờ nhận thưởng lên đầu, rồi đang làm, đã nhận xuống cuối
      out[t.key] = [...list.filter(isReady), ...list.filter((m) => !isReady(m) && !isClaimed(m)), ...list.filter(isClaimed)];
    }
    return out;
  }, [missions]);

  if (loadFail) return <LoadError message={loadFail} />;
  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Spinner />
      </div>
    );
  }

  const list = byTab[tab];
  const doneCount = list.filter(isClaimed).length;
  const earned = list.filter(isClaimed).reduce((s, m) => s + m.rewardPoints, 0);
  const readyCount = list.filter(isReady).length;
  const totalReward = list.reduce((s, m) => s + m.rewardPoints, 0);
  const current = TABS.find((t) => t.key === tab);

  return (
    <div className="page">
      <PageHeader icon={Target} tone="violet" title="Nhiệm vụ" />

      <div className="mt-6">
        <CheckInCard onCheckedIn={load} />
      </div>

      <section className="mt-8">
        <Tabs
          value={tab}
          onChange={setTab}
          items={TABS.map((t) => ({ key: t.key, label: t.label, count: `${byTab[t.key].filter(isClaimed).length}/${byTab[t.key].length}` }))}
        />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl bg-white px-4 py-3 shadow-elevation-1">
          <p className="font-display text-lg font-black text-[#0b2340]">
            Đã nhận {doneCount}/{list.length} nhiệm vụ · <span className="text-sky-600">+{earned}</span>
            <span className="text-base text-slate-400">/{totalReward} điểm</span>
          </p>
          {readyCount > 0 ? <p className="text-sm font-extrabold text-amber-600">{readyCount} nhiệm vụ chờ nhận thưởng</p> : <p className="text-sm font-bold text-slate-400">{current.reset}</p>}
        </div>

        {claimError && <p className="mt-3 text-sm font-bold text-red-500">{claimError}</p>}
        {list.length === 0 ? (
          <p className="mt-4 text-caption text-slate-500">Chưa có nhiệm vụ nào.</p>
        ) : (
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {list.map((m) => (
              <MissionCard key={m._id} mission={m} learnTo={learnTo} claiming={claimingId === m._id} onClaim={claim} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
