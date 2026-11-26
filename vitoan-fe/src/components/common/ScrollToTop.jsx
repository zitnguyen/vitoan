import { useEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const positions = new Map();

export default function ScrollToTop() {
  const { pathname, key } = useLocation();
  const type = useNavigationType();

  // Ghi nhớ vị trí cuộn của trang hiện tại.
  useEffect(() => {
    const save = () => positions.set(key, window.scrollY);
    window.addEventListener("scroll", save, { passive: true });
    return () => window.removeEventListener("scroll", save);
  }, [key]);

  useEffect(() => {
    if (type !== "POP") {
      window.scrollTo(0, 0);
      return undefined;
    }
    const target = positions.get(key) || 0;
    if (!target) {
      window.scrollTo(0, 0);
      return undefined;
    }
    let tries = 0;
    let timer;
    const attempt = () => {
      window.scrollTo(0, target);
      if (Math.abs(window.scrollY - target) > 2 && tries++ < 30) timer = setTimeout(attempt, 100);
    };
    attempt();
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return null;
}
