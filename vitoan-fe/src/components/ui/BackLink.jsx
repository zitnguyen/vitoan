import { Link } from "react-router-dom";
import useGoBack from "../../lib/useGoBack.js";

// Nút "Quay lại": bấm thường thì lùi đúng trang trước, bấm giữa hoặc mở tab mới thì vào trang dự phòng.
export default function BackLink({ fallback, onBack, children, ...props }) {
  const goBack = useGoBack(fallback);
  return (
    <Link
      to={fallback}
      onClick={(e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        (onBack || goBack)();
      }}
      {...props}
    >
      {children}
    </Link>
  );
}
