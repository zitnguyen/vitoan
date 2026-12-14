import { useEffect, useRef } from "react";

// Lớp phủ dùng chung cho hộp thoại: báo cho trình đọc màn hình, khoá cuộn trang phía sau,
// và đóng bằng phím Esc (chỉ khi hộp thoại đó vốn cho bấm ra ngoài để đóng).
// Đếm số hộp thoại đang mở để hộp chồng nhau đóng theo thứ tự nào cũng mở lại được cuộn trang.
let opened = 0;

export default function Overlay({ onClose, label, children, ...props }) {
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    opened += 1;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && close.current?.();
    window.addEventListener("keydown", onKey);
    return () => {
      opened -= 1;
      if (!opened) document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div role="dialog" aria-modal="true" aria-label={label} {...props}>
      {children}
    </div>
  );
}
