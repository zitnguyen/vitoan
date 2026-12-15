import { useEffect, useState } from "react";
import Spinner from "../../components/ui/Spinner.jsx";
import { cn } from "../../lib/utils";
import UserAvatar from "../../components/common/UserAvatar.jsx";
import { Search, X } from "lucide-react";
import { NoticeIcon } from "../notifications/NoticeItem.jsx";
import Overlay from "../../components/ui/Overlay.jsx";

// ---------- Hộp chọn bạn để thách đấu ----------
export function ChallengePicker({ friends, target, setTarget, subjectName, hours = 24, busy, onSend, onClose }) {
  const [q, setQ] = useState("");
  const norm = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
  const list = (friends || []).filter((f) => norm(f.name).includes(norm(q.trim())));
  const picked = (friends || []).find((f) => f.id === target);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const row = (active) =>
    cn(
      "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition",
      active ? "bg-violet-50 ring-2 ring-violet-400" : "hover:bg-slate-50"
    );
  const radio = (active) => (
    <span className={cn("ml-auto flex h-5 w-5 shrink-0 items-center justify-center rounded-full ring-2", active ? "bg-violet-600 ring-violet-600" : "ring-slate-300")}>
      {active && <span className="h-2 w-2 rounded-full bg-white" />}
    </span>
  );

  return (
    <Overlay className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Chọn bạn để thách đấu" className="flex max-h-[88vh] w-full max-w-md flex-col rounded-t-3xl bg-white shadow-elevation-3 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 pb-4 pt-5">
          <div>
            <p className="font-display text-xl font-black text-slate-800">Đấu thách đấu</p>
            <p className="text-sm font-semibold text-slate-500">{subjectName ? `Môn ${subjectName} · ` : ""}10 câu, em làm trước</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-5 pt-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm tên bạn…"
              className="w-full rounded-full border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 font-semibold outline-none transition focus:border-violet-400 focus:bg-white"
            />
          </div>
        </div>

        <div className="mt-3 min-h-0 flex-1 overflow-y-auto px-3 pb-2">
          {!q && (
            <button type="button" onClick={() => setTarget("")} className={row(!target)}>
              <NoticeIcon icon="megaphone" className="h-10 w-10" />
              <span className="min-w-0">
                <span className="block font-bold text-slate-800">Cả lớp</span>
                <span className="block text-xs font-semibold text-slate-400">Bạn nào nhận trước thì đấu với em</span>
              </span>
              {radio(!target)}
            </button>
          )}
          {!friends ? (
            <div className="py-6"><Spinner /></div>
          ) : list.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm font-semibold text-slate-400">{q ? "Không tìm thấy bạn nào." : "Lớp chưa có bạn nào khác."}</p>
          ) : (
            <>
              {!q && <p className="px-3 pb-1 pt-3 text-xs font-extrabold uppercase tracking-wider text-slate-400">Bạn cùng lớp ({friends.length})</p>}
              {list.map((f) => (
                <button key={f.id} type="button" onClick={() => setTarget(f.id)} className={row(target === f.id)}>
                  <UserAvatar user={{ _id: f.id, fullName: f.name, avatarUrl: f.avatarUrl, equippedFrame: f.equippedFrame }} size="h-10 w-10" decoSize="text-xs" showVip={false} />
                  <span className="min-w-0 break-words font-bold text-slate-800">{f.name}</span>
                  {radio(target === f.id)}
                </button>
              ))}
            </>
          )}
        </div>

        <div className="border-t border-slate-100 p-4">
          <p className="mb-3 text-center text-xs font-semibold text-slate-500">
            Sau khi em chơi xong, {picked ? "bạn ấy" : "các bạn"} có {hours} giờ để nhận lời hoặc từ chối. Quá hạn lời mời tự đóng.
          </p>
          <button type="button" onClick={onSend} disabled={busy} className="w-full rounded-full bg-violet-600 px-6 py-3 font-display text-lg font-black text-white shadow-[0_4px_0_0_#5b21b6] transition hover:-translate-y-0.5 disabled:opacity-60">
            {busy ? "Đang tạo trận…" : picked ? `Thách đấu ${picked.name}` : "Thách đấu cả lớp"}
          </button>
        </div>
      </div>
    </Overlay>
  );
}
