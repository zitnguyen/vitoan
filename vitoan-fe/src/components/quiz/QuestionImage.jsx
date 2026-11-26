import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Maximize2, X } from "lucide-react";

// Ảnh minh hoạ câu hỏi: tự phóng to/thu nhỏ để LẤP ĐẦY khung chứa (giữ tỉ lệ), nên khung to bao nhiêu ảnh to bấy nhiêu.
// Bấm vào ảnh để xem toàn màn hình. Khung chứa cần có chiều cao xác định (vd flex-1 min-h-0, hoặc h-64).
// `zoom` giữ lại cho tương thích với chỗ gọi cũ, không còn dùng.
export default function QuestionImage({ src, alt = "", className = "", zoom: _zoom }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} title="Bấm để xem ảnh to" className={`group absolute inset-0 flex items-center justify-center p-2 ${className}`}>
        <img src={src} alt={alt} draggable={false} className="h-full w-full object-contain" />
        <span className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-slate-500 opacity-70 shadow ring-1 ring-slate-200 transition group-hover:opacity-100">
          <Maximize2 className="h-4 w-4" />
        </span>
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/80 p-4 sm:p-8" onClick={() => setOpen(false)} role="dialog" aria-modal="true">
            <img src={src} alt={alt} className="h-full w-full rounded-2xl bg-white object-contain p-4 shadow-2xl" />
            <button type="button" onClick={() => setOpen(false)} aria-label="Đóng" className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-600 shadow-lg">
              <X className="h-6 w-6" />
            </button>
          </div>,
          document.body
        )}
    </>
  );
}

// Ảnh trong một ô đáp án: chiếm hết phần trống phía trên chữ của đáp án.
export function ChoiceImage({ src }) {
  return (
    <span className="relative block min-h-[4.5rem] w-full flex-1">
      <img src={src} alt="" draggable={false} className="absolute inset-0 h-full w-full object-contain" />
    </span>
  );
}
