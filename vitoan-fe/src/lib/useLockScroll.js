import { useEffect } from "react";

// Khoá cuộn trang nền khi đang mở một màn toàn màn hình (thi đấu trường, ôn câu sai…).
export default function useLockScroll(active) {
  useEffect(() => {
    if (!active) return undefined;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev;
    };
  }, [active]);
}
