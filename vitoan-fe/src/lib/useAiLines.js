import { useEffect, useState } from "react";

// Lấy nhận xét AI và tách thành từng ý. Lỗi hoặc rỗng thì trả "error" để nơi gọi dùng câu dự phòng.
export default function useAiLines(key, fetcher) {
  const [state, setState] = useState({ key: null, status: "loading", lines: [] });

  useEffect(() => {
    if (!key) return undefined;
    let alive = true;
    fetcher()
      .then((res) => {
        const lines = String(res.data.review || "")
          .split("\n")
          .map((l) => l.replace(/^[\s*\-•\d.)]+/, "").replace(/\*\*/g, "").trim())
          .filter(Boolean);
        if (alive) setState({ key, status: lines.length ? "ok" : "error", lines });
      })
      .catch(() => alive && setState({ key, status: "error", lines: [] }));
    return () => {
      alive = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!key) return { status: "error", lines: [] };
  return state.key === key ? state : { status: "loading", lines: [] };
}
