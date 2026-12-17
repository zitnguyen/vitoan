import { Link, useLocation } from "react-router-dom";
import { BarChart3, History } from "./icons.jsx";
import { cn } from "../../lib/utils";

// Hai trang cùng mục "Tiến độ" trên menu: chuyển qua lại không cần quay ra menu
const TABS = [
  { to: "/thong-ke", label: "Thống kê học tập", Icon: BarChart3 },
  { to: "/lich-su", label: "Lịch sử làm bài", Icon: History },
];

export default function ProgressTabs() {
  const { pathname } = useLocation();
  return (
    <nav aria-label="Tiến độ" className="mb-4 flex gap-2">
      {TABS.map((t) => {
        const active = pathname === t.to;
        return (
          <Link
            key={t.to}
            to={t.to}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-full px-4 py-2 text-sm font-extrabold transition",
              active ? "bg-primary text-white shadow-[0_4px_0_0_#1d4ed8]" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:text-primary"
            )}
          >
            <t.Icon className="h-5 w-5" /> {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
