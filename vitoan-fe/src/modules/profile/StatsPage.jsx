import { useEffect, useState } from "react";
import { BarChart3, ListChecks, Percent, Flame } from "../../components/ui/icons.jsx";
import { attemptService } from "../../api/services";
import Spinner from "../../components/ui/Spinner.jsx";
import WeakKnowledgeSection from "./WeakKnowledgeSection.jsx";
import { cn } from "../../lib/utils";
import PageHeader, { HeaderStat } from "../../components/ui/PageHeader.jsx";
import LoadError from "../../components/ui/LoadError.jsx";

function StatCard({ icon: Icon, label, value, color }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white p-5 shadow-elevation-1">
      <span className={cn("flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl", color)}>
        <Icon className="h-9 w-9" />
      </span>
      <div>
        <p className="font-display text-xl font-extrabold text-slate-800">{value}</p>
        <p className="text-caption text-slate-500">{label}</p>
      </div>
    </div>
  );
}

function TrendChart({ byDate }) {
  const max = Math.max(10, ...byDate.map((d) => d.attempts));
  return (
    <div className="flex h-40 items-end gap-1.5">
      {byDate.map((d) => (
        <div key={d.date} className="flex min-w-0 flex-1 flex-col items-center gap-1 max-sm:even:[&>span]:invisible">
          <div className="flex h-32 w-full items-end justify-center">
            <div
              className="w-full max-w-[18px] rounded-t-md bg-secondary/70 transition-[height]"
              style={{ height: `${(d.attempts / max) * 100}%`, minHeight: d.attempts > 0 ? "4px" : "0" }}
              title={`${d.date}: ${d.attempts} lượt, ${d.avgPercent}% đúng`}
            />
          </div>
          <span className="text-xs text-slate-400 sm:text-xs">{d.date.slice(8, 10)}/{d.date.slice(5, 7)}</span>
        </div>
      ))}
    </div>
  );
}

function SubjectBar({ item }) {
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold text-slate-700">{item.subject}</span>
        <span className="text-caption text-slate-400">{item.count} lượt · {item.avgPercent}% đúng</span>
      </div>
      <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${item.avgPercent}%` }} />
      </div>
    </div>
  );
}

export default function StatsPage() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadFail, setLoadFail] = useState("");

  useEffect(() => {
    attemptService.stats().then((res) => {
      setStats(res.data);
      setLoading(false);
    }).catch((err) => setLoadFail(err.apiMessage || "Không thể tải dữ liệu"));
  }, []);

  if (loadFail) return <LoadError message={loadFail} />;

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Spinner />
      </div>
    );
  }

  return (
    <div>
      <div className="page">
        <PageHeader
          icon={BarChart3}
          tone="blue"
          title="Thống kê học tập"
          subtitle="Theo dõi kết quả và những phần kiến thức em hay sai"
        />

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard icon={ListChecks} label="lượt làm bài (luyện tập, kiểm tra)" value={stats.totalAttempts} color="bg-secondary/10 text-secondary" />
          <StatCard icon={Percent} label="đúng trung bình mỗi bài" value={`${stats.avgPercent}%`} color="bg-primary/10 text-primary" />
          <StatCard icon={Flame} label="ngày học liên tiếp" value={stats.streak} color="bg-amber-100 text-amber-500" />
        </div>

        <WeakKnowledgeSection />

        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="rounded-2xl bg-white p-6 shadow-elevation-1">
            <p className="font-display font-bold text-slate-800">Số bài em làm trong 14 ngày qua</p>
            {stats.byDate.some((d) => d.attempts > 0) ? (
              <div className="mt-4">
                <TrendChart byDate={stats.byDate} />
              </div>
            ) : (
              <p className="mt-3 text-caption text-slate-500">14 ngày qua em chưa làm bài nào.</p>
            )}
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-elevation-1">
            <p className="font-display font-bold text-slate-800">Kết quả theo môn học</p>
            {stats.bySubject.length === 0 ? (
              <p className="mt-3 text-caption text-slate-500">Chưa có dữ liệu, hãy luyện tập vài bài nhé!</p>
            ) : (
              <div className="mt-4 space-y-4">
                {stats.bySubject.map((item) => (
                  <SubjectBar key={item.subject} item={item} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
