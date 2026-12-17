import { useEffect, useState } from "react";
import { Search, ArrowLeft } from "lucide-react";
import { adminStatsService } from "../../../api/services";
import Button from "../../../components/ui/Button.jsx";
import Spinner from "../../../components/ui/Spinner.jsx";
import { cn } from "../../../lib/utils";
import { AdminHeader, Card, adminPageClass, inputClass } from "../components/adminUi.jsx";

// Kiểm duyệt Trợ lý AI: xem lại các cuộc trò chuyện của học sinh (chỉ đọc).
function ChatDetail({ id, onBack }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    adminStatsService.chat(id).then((r) => setData(r.data));
  }, [id]);
  if (!data) return <div className="flex justify-center py-16"><Spinner /></div>;
  const { conversation, messages } = data;
  return (
    <div>
      <button type="button" onClick={onBack} className="mb-3 inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline">
        <ArrowLeft className="h-4 w-4" /> Danh sách
      </button>
      <p className="mb-3 text-sm text-slate-500">
        <b className="text-slate-700">{conversation.student?.fullName || "Đã xoá tài khoản"}</b> · {new Date(conversation.createdAt).toLocaleString("vi-VN")} · {messages.length} tin
      </p>
      <Card className="space-y-3">
        {messages.map((m) => (
          <div key={m._id} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-sm", m.role === "user" ? "bg-primary text-white" : "bg-slate-100 text-slate-700")}>
              {m.content}
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}

export default function AdminChatsPage() {
  const [items, setItems] = useState(null);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    setPage(1);
  }, [search]);
  useEffect(() => {
    adminStatsService.chats({ q: search || undefined, page }).then((r) => {
      setItems(r.data);
      setTotal(r.total);
      setPages(r.pages);
    });
  }, [search, page]);

  return (
    <div className={adminPageClass}>
      <AdminHeader title="Trợ lý AI" subtitle={`${total.toLocaleString("vi-VN")} cuộc trò chuyện của học sinh — xem lại để kiểm duyệt.`} />
      {open ? (
        <ChatDetail id={open} onBack={() => setOpen(null)} />
      ) : (
        <>
          <div className="relative mb-4 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className={cn(inputClass, "pl-9")} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo câu hỏi hoặc tên học sinh…" />
          </div>
          {!items ? (
            <div className="flex justify-center py-16"><Spinner /></div>
          ) : items.length === 0 ? (
            <Card className="py-12 text-center text-slate-400">{search ? "Không có cuộc trò chuyện phù hợp." : "Chưa có cuộc trò chuyện nào."}</Card>
          ) : (
            <Card className="divide-y divide-slate-100 !p-0">
              {items.map((c) => (
                <button key={c._id} type="button" onClick={() => setOpen(c._id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-800">{c.title}</p>
                    <p className="text-sm text-slate-500">{c.student?.fullName || "Đã xoá tài khoản"} · {new Date(c.updatedAt).toLocaleString("vi-VN")}</p>
                  </div>
                  <span className="shrink-0 text-sm font-bold text-slate-400">{c.messageCount} tin</span>
                </button>
              ))}
            </Card>
          )}
          {pages > 1 && (
            <div className="mt-4 flex items-center justify-center gap-3">
              <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</Button>
              <span className="text-sm font-semibold text-slate-600">Trang {page}/{pages}</span>
              <Button variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Sau</Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
