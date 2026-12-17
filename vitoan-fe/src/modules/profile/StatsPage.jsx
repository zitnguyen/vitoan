import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ListChecks, Percent, Flame, RotateCcw } from "../../components/ui/icons.jsx";
import { attemptService, subjectService } from "../../api/services";
import Tabs from "../../components/ui/Tabs.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import WeakKnowledgeSection from "./WeakKnowledgeSection.jsx";
import { cn } from "../../lib/utils";
import ProgressTabs from "../../components/ui/ProgressTabs.jsx";
import LoadError from "../../components/ui/LoadError.jsx";
import Chip from "../../components/ui/Chip.jsx";
import StatCard from "../../components/ui/StatCard.jsx";

function TrendChart({ byDate }) {
  const max = Math.max(10, ...byDate.map((d) => d.questions));
  return (
    <div className="flex h-40 items-end gap-1.5">
      {byDate.map((d) => (
        <div key={d.date} className="flex min-w-0 flex-1 flex-col items-center gap-1 max-sm:even:[&>span]:invisible">
          <div className="flex h-32 w-full items-end justify-center">
            <div
              className="w-full max-w-[18px] rounded-t-md bg-secondary/70 transition-[height]"
              style={{ height: `${(d.questions / max) * 100}%`, minHeight: d.questions > 0 ? "4px" : "0" }}
              title={d.questions ? `${d.date.slice(8, 10)}/${d.date.slice(5, 7)}: ${d.questions} lượt, ${d.avgPercent}% đúng` : `${d.date.slice(8, 10)}/${d.date.slice(5, 7)}: chưa làm bài`}
            />
          </div>
          <span className="text-xs text-slate-400 sm:text-xs">{d.date.slice(8, 10)}/{d.date.slice(5, 7)}</span>
        </div>
      ))}
    </div>
  );
}

// So sánh 7 ngày gần nhất với 7 ngày trước đó, tính theo câu.
function WeekCompare({ week }) {
  const { thisWeek, lastWeek, accuracyDelta } = week;
  const cell = (label, w) => (
    <div className="min-w-0 flex-1 rounded-xl bg-slate-50 px-4 py-3">
      <p className="text-caption font-semibold text-slate-500">{label}</p>
      <p className="font-display text-xl font-extrabold text-slate-800">{w.questions} <span className="text-sm font-bold text-slate-500">lượt trả lời</span></p>
      <p className="text-sm font-semibold text-slate-600">{w.accuracy === null ? "Chưa làm bài" : `${w.accuracy}% đúng · ${w.activeDays} ngày học`}</p>
    </div>
  );
  return (
    <div className="mt-3 flex flex-wrap items-stretch gap-3">
      {cell("7 ngày qua", thisWeek)}
      {cell("7 ngày trước đó", lastWeek)}
      {accuracyDelta !== null && (
        <div className="flex items-center">
          <Chip tone={accuracyDelta > 0 ? "green" : accuracyDelta < 0 ? "rose" : "slate"}>
            {accuracyDelta > 0 ? `+${accuracyDelta}%` : `${accuracyDelta}%`} so với 7 ngày trước đó
          </Chip>
        </div>
      )}
    </div>
  );
}

const RANGE_TABS = [
  { key: "all", label: "Từ đầu đến nay" },
  { key: "30", label: "30 ngày qua" },
  { key: "7", label: "7 ngày qua" },
];
const RANGE_NAME = { all: "từ đầu đến nay", 30: "30 ngày qua", 7: "7 ngày qua" };
const fmtDate = (k) => (k ? `${k.slice(8, 10)}/${k.slice(5, 7)}/${k.slice(0, 4)}` : "");

function SubjectBar({ item }) {
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold text-slate-700">{item.subject}</span>
        <span className="text-caption text-slate-400">{item.questions} lượt · {item.avgPercent}% đúng</span>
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
  const [subjects, setSubjects] = useState([]);
  const [subject, setSubject] = useState(""); // "" = tất cả các môn; áp dụng cho cả trang
  const [range, setRange] = useState("all"); // khoảng thời gian của các số tổng: all | 30 | 7
  const [fetching, setFetching] = useState(false);

  useEffect(() => {
    subjectService.list().then((res) => setSubjects(res.data)).catch(() => {});
  }, []);

  // Đổi môn thì giữ số cũ trên màn hình (mờ đi) rồi thay, không nhấp nháy cả trang.
  useEffect(() => {
    let cancelled = false;
    setFetching(true);
    attemptService.stats({ subject: subject || undefined, range }).then((res) => {
      if (cancelled) return;
      setStats(res.data);
      setLoading(false);
      setFetching(false);
    }).catch((err) => !cancelled && setLoadFail(err.apiMessage || "Không thể tải dữ liệu"));
    return () => {
      cancelled = true;
    };
  }, [subject, range]);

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
        <div className="flex flex-wrap items-start justify-between gap-x-4">
          <ProgressTabs />
          <Tabs value={subject} onChange={setSubject} size="sm" items={[{ _id: "", name: "Tất cả môn" }, ...subjects].map((s) => ({ key: s._id, label: s.name }))} />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="font-bold text-slate-700">
            {stats.period.from ? (
              <>
                Số liệu từ <span className="text-primary">{fmtDate(stats.period.from)}</span> đến nay
                {range === "all" && <span className="font-semibold text-slate-500"> (ngày em làm bài đầu tiên)</span>}
              </>
            ) : (
              "Em chưa làm bài nào"
            )}
          </p>
          <Tabs value={range} onChange={setRange} size="sm" items={RANGE_TABS} />
        </div>

        <div className={cn("transition-opacity", fetching && "opacity-50")}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          <StatCard icon={ListChecks} label="câu đã làm" value={stats.distinctQuestions} sub={stats.questions ? `Trả lời tổng cộng ${stats.questions} lượt` : range === "all" ? "Chưa làm câu nào" : "Chưa làm câu nào trong khoảng này"} color="bg-secondary/10 text-secondary" />
          <StatCard icon={Percent} label="tỉ lệ đúng" value={stats.questions ? `${stats.accuracy}%` : "—"} sub={stats.questions ? `${stats.correct} đúng trên ${stats.questions} lượt trả lời` : "Làm bài để có tỉ lệ"} color="bg-primary/10 text-primary" />
          <StatCard
            icon={RotateCcw}
            label="câu cần ôn"
            value={stats.needReview}
            sub={stats.everWrong ? `Hiện tại · đã ôn xong ${stats.mastered}/${stats.everWrong} câu từng sai` : "Chưa có câu nào sai"}
            progress={stats.everWrong ? Math.round((stats.mastered / stats.everWrong) * 100) : undefined}
            to="/on-tap"
            color="bg-violet-100 text-violet-600"
          />
          <StatCard icon={Flame} label="ngày học liên tiếp" value={stats.streak} sub={stats.doneToday ? "Hôm nay em đã làm bài" : "Hôm nay em chưa làm bài"} color="bg-amber-100 text-amber-500" />
        </div>

        <WeakKnowledgeSection subject={subject} />

        <div className={cn("mt-5 grid grid-cols-1 gap-5", !subject && "lg:grid-cols-2")}>
          <div className="rounded-2xl bg-white p-6 shadow-elevation-1">
            <p className="font-display font-bold text-slate-800">Em học thế nào trong 14 ngày qua</p>
            <WeekCompare week={stats.week} />
            {stats.byDate.some((d) => d.questions > 0) ? (
              <div className="mt-4">
                <p className="mb-1 text-sm font-semibold text-slate-500">Số lượt trả lời mỗi ngày</p>
                <TrendChart byDate={stats.byDate} />
              </div>
            ) : (
              <p className="mt-3 text-caption text-slate-500">14 ngày qua em chưa làm bài nào.</p>
            )}
          </div>

          {!subject && (
          <div className="rounded-2xl bg-white p-6 shadow-elevation-1">
            <p className="font-display font-bold text-slate-800">Kết quả theo môn học <span className="font-semibold text-slate-500">· {RANGE_NAME[range]}</span></p>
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
          )}
        </div>
        </div>
      </div>
    </div>
  );
}
