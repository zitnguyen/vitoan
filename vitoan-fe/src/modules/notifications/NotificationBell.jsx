import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";
import { notificationService } from "../../api/services";
import NoticeItem from "./NoticeItem.jsx";

export default function NotificationBell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ items: [], unread: 0 });
  const ref = useRef(null);

  const load = useCallback(() => {
    notificationService.list().then((r) => setData(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load, pathname]);
  useEffect(() => {
    const t = setInterval(load, 60000);
    window.addEventListener("notifications-changed", load);
    return () => {
      clearInterval(t);
      window.removeEventListener("notifications-changed", load);
    };
  }, [load]);
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  async function openItem(n, { navigate: go = true } = {}) {
    setOpen(false);
    if (!n.live && !n.read) await notificationService.markRead(n._id).catch(() => {});
    if (go && n.link) navigate(n.link);
    load();
  }

  async function readAll() {
    await notificationService.readAll().catch(() => {});
    load();
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Thông báo${data.unread ? `, ${data.unread} chưa đọc` : ""}`}
        className="relative flex h-10 w-10 items-center justify-center rounded-full text-slate-600 transition hover:bg-primary/10 hover:text-primary active:scale-[0.96]"
      >
        <Bell className="h-6 w-6" />
        {data.unread > 0 && (
          <span className="absolute right-0 top-0 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-rose-500 px-1 text-xs font-extrabold text-white ring-2 ring-white">
            {data.unread > 9 ? "9+" : data.unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[24rem] max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white p-2 shadow-[0_24px_60px_-20px_rgba(11,35,64,0.45)]">
          <div className="flex items-center justify-between px-3 py-2">
            <p className="font-display text-lg font-black text-slate-800">Thông báo</p>
            {data.items.some((n) => !n.live && !n.read) && (
              <button type="button" onClick={readAll} className="text-sm font-bold text-primary hover:underline">Đánh dấu đã đọc</button>
            )}
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {data.items.length === 0 ? (
              <p className="px-3 py-8 text-center font-semibold text-slate-400">Chưa có thông báo nào</p>
            ) : (
              data.items.map((n) => <NoticeItem key={n._id} n={n} compact onOpen={openItem} />)
            )}
          </div>
        </div>
      )}
    </div>
  );
}
