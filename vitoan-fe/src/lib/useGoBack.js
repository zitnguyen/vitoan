import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";

// Quay lại đúng trang em vừa đến. Mở thẳng bằng đường dẫn (không có trang trước trong web) thì về trang dự phòng.
export default function useGoBack(fallback) {
  const navigate = useNavigate();
  const { key } = useLocation();
  return useCallback(() => {
    if (key !== "default") navigate(-1);
    else navigate(fallback, { replace: true });
  }, [key, navigate, fallback]);
}
