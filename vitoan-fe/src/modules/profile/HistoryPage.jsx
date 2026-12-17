import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, ClipboardCheck, BookOpen, History, ListChecks, Percent } from "../../components/ui/icons.jsx";
import { attemptService, subjectService } from "../../api/services";
import Spinner from "../../components/ui/Spinner.jsx";
import Tabs from "../../components/ui/Tabs.jsx";
import Chip from "../../components/ui/Chip.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import StatCard from "../../components/ui/StatCard.jsx";
import ProgressTabs from "../../components/ui/ProgressTabs.jsx";
import LoadError from "../../components/ui/LoadError.jsx";
import { cn } from "../../lib/utils";

const PAGE_SIZE = 12;
const KIND_TABS = [
  { key: "all", label: "Tất cả" },
  { key: "practice", label: "Luyện tập" },
  { key: "test", label: "Kiểm tra" },
];
// Khoảng thời gian dùng đúng cách gọi và cách tính như trang Thống kê
const RANGE_TABS = [
  { key: "all", label: "Từ đầu đến nay" },
  { key: "30", label: "30 ngày qua" },
  { key: "7", label: "7 ngày qua" },
];
const KIND = {
  practice: { label: "Luyện tập", icon: BookOpen, bubble: "bg-primary/10 text-primary", to: (id) => `/ket-qua/${id}` },
  test: { label: "Kiểm tra", icon: ClipboardCheck, bubble: "bg-vietnamese/10 text-vietnamese", to: (id) => `/kiem-tra/ket-qua/${id}` },
};
const SUBJECT_TONE = { toan: "blue", "tieng-viet": "green" };
const fmtDate = (k) => (k ? `${k.slice(8, 10)}/${k.slice(5, 7)}/${k.slice(0, 4)}` : "");

function AttemptCard({ item }) {
  const kind = KIND[item.kind];
  const Icon = kind.icon;
  const percent = Math.round((item.score / item.totalQuestions) * 100);
  return (
    <Link
      to={kind.to(item._id)}
      className="group flex items-center gap-3 rounded-2xl bg-white p-4 shadow-elevation-1 transition hover:-translate-y-0.5 hover:shadow-elevation-2 sm:p-5"
    >
      <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl", kind.bubble)}>
        <Icon className="h-6 w-6" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-display font-bold text-slate-800 max-sm:break-words sm:truncate">{item.title}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          {item.subject && <Chip tone={SUBJECT_TONE[item.subject.slug] || "slate"}>{item.subject.name}</Chip>}
          <Chip>{kind.label}</Chip>
          <span className="text-caption text-slate-500">{new Date(item.createdAt).toLocaleString("vi-VN")}</span>
        </div>
      </div>
      <span
        className={cn(
          "shrink-0 rounded-full px-3 py-1 font-display text-body-lg font-extrabold",
          percent >= 70 ? "bg-primary/10 text-primary" : percent >= 40 ? "bg-amber-100 text-amber-600" : "bg-red-100 text-red-500"
        )}
        title={`${item.score}/${item.totalQuestions} câu đúng`}
      >
        {item.score}/{item.totalQuestions}
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-primary" />
    </Link>
  );
}

export default function HistoryPage() {
  const [subjects, setSubjects] = useState([]);
  const [subject, setSubject] = useState(""); // "" = tất cả các môn
  const [kind, setKind] = useState("all");
  const [range, setRange] = useState("all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [fetching, setFetching] = useState(true);
  const [loadFail, setLoadFail] = useState("");

  useEffect(() => {
    subjectService.list().then((res) => setSubjects(res.data)).catch(() => {});
  }, []);

  // Đổi bộ lọc thì giữ danh sách cũ (mờ đi) rồi thay, không nhấp nháy cả trang.
  useEffect(() => {
    let cancelled = false;
    setFetching(true);
    attemptService
      .history({ subject: subject || undefined, kind, range, page, limit: PAGE_SIZE })
      .then((res) => {
        if (cancelled) return;
        setData(res.data);
        setFetching(false);
      })
      .catch((err) => !cancelled && setLoadFail(err.apiMessage || "Không thể tải dữ liệu"));
    return () => {
      cancelled = true;
    };
  }, [subject, kind, range, page]);

  // Đổi bộ lọc nào cũng quay về trang 1
  const pick = (setter) => (value) => {
    setter(value);
    setPage(1);
  };
  const filtered = subject !== "" || kind !== "all" || range !== "all";
  const clearFilters = () => {
    setSubject("");
    setKind("all");
    setRange("all");
    setPage(1);
  };

  if (loadFail) return <LoadError message={loadFail} />;
  if (!data) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Spinner />
      </div>
    );
  }

  const { items, summary, counts, pages, total } = data;
  const first = (data.page - 1) * PAGE_SIZE + 1;
  const kindTabs = KIND_TABS.map((t) => ({ ...t, count: counts[t.key] }));

  return (
    <div className="page">
      <div className="flex flex-wrap items-start justify-between gap-x-4">
        <ProgressTabs />
        <Tabs value={subject} onChange={pick(setSubject)} size="sm" items={[{ _id: "", name: "Tất cả môn" }, ...subjects].map((s) => ({ key: s._id, label: s.name }))} />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Tabs value={kind} onChange={pick(setKind)} size="sm" items={kindTabs} />
        <Tabs value={range} onChange={pick(setRange)} size="sm" items={RANGE_TABS} />
      </div>

      <div className={cn("transition-opacity", fetching && "opacity-50")}>
        <p className="mt-3 font-bold text-slate-700">
          {summary.period.from ? (
            <>
              Số liệu từ <span className="text-primary">{fmtDate(summary.period.from)}</span> đến nay
            </>
          ) : (
            "Chưa có lượt làm bài nào"
          )}
        </p>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
          <StatCard
            icon={ListChecks}
            label="lượt làm bài"
            value={summary.attempts}
            sub={kind === "all" ? `Luyện tập ${counts.practice} · Kiểm tra ${counts.test}` : KIND[kind].label}
            color="bg-secondary/10 text-secondary"
          />
          <StatCard
            icon={Percent}
            label="tỉ lệ đúng"
            value={summary.attempts ? `${summary.accuracy}%` : "—"}
            sub={summary.attempts ? `${summary.correct} đúng trên ${summary.questions} lượt trả lời` : "Không có lượt nào"}
            color="bg-primary/10 text-primary"
          />
        </div>

        {total === 0 ? (
          <EmptyState
            icon={History}
            className="mt-5"
            action={
              filtered ? (
                <button type="button" onClick={clearFilters} className="mt-2 rounded-full bg-primary px-6 py-2.5 font-black text-white shadow-[0_4px_0_0_#1d4ed8] transition hover:-translate-y-0.5">
                  Xóa bộ lọc
                </button>
              ) : (
                <Link to="/" className="mt-2 rounded-full bg-primary px-6 py-2.5 font-black text-white shadow-[0_4px_0_0_#1d4ed8] transition hover:-translate-y-0.5">
                  Học ngay thôi!
                </Link>
              )
            }
          >
            {filtered ? "Không có lượt làm bài nào khớp bộ lọc" : "Em chưa có lượt làm bài nào"}
          </EmptyState>
        ) : (
          <>
            <div className="mt-5 grid grid-cols-1 gap-3 lg:grid-cols-2">
              {items.map((item) => (
                <AttemptCard key={`${item.kind}-${item._id}`} item={item} />
              ))}
            </div>
            {pages > 1 && (
              <div className="mt-5 flex items-center justify-center gap-3">
                <button
                  type="button"
                  aria-label="Trang trước"
                  disabled={data.page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-600 shadow-elevation-1 transition enabled:hover:-translate-y-0.5 disabled:opacity-40"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <span className="min-w-[8rem] text-center font-bold text-slate-600">
                  {first}–{Math.min(data.page * PAGE_SIZE, total)} / {total} lượt
                </span>
                <button
                  type="button"
                  aria-label="Trang sau"
                  disabled={data.page >= pages}
                  onClick={() => setPage((p) => p + 1)}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-600 shadow-elevation-1 transition enabled:hover:-translate-y-0.5 disabled:opacity-40"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
