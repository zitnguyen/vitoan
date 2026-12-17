import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { missionService } from "../../api/services";
import { useAuth } from "../../context/AuthContext.jsx";
import { Img3D } from "../../lib/icons3d.jsx";
import { Confetti } from "../../modules/home/LandingFx.jsx";
import Overlay from "../ui/Overlay.jsx";

// Em chọn "Để sau" thì không hiện lại nhiệm vụ đó cho tới khi tải lại trang (vẫn nhận được ở trang Nhiệm vụ).
const postponed = new Set();

// Bảng báo "em hoàn thành nhiệm vụ" kèm nút Nhận thưởng (sự kiện "missions-ready" từ axiosClient).
// Nhận xong gửi "missions-claimed" để trang Nhiệm vụ đang mở tự cập nhật.
export default function MissionReward() {
  const { refreshUser } = useAuth();
  const [ready, setReady] = useState([]);
  const [claiming, setClaiming] = useState(false);
  const [got, setGot] = useState(null); // { total, count } sau khi nhận xong
  const [error, setError] = useState("");

  useEffect(() => {
    const onReady = (e) => {
      const fresh = e.detail.filter((m) => !postponed.has(m._id));
      if (!fresh.length) return;
      setGot(null);
      setReady((list) => [...list, ...fresh.filter((m) => !list.some((x) => x._id === m._id))]);
    };
    window.addEventListener("missions-ready", onReady);
    return () => window.removeEventListener("missions-ready", onReady);
  }, []);

  if (!ready.length && !got) return null;

  const close = () => {
    ready.forEach((m) => postponed.add(m._id));
    setReady([]);
    setGot(null);
    setError("");
  };

  async function claimAll() {
    setClaiming(true);
    setError("");
    let total = 0;
    let count = 0;
    for (const m of ready) {
      try {
        await missionService.claim(m._id);
        total += m.rewardPoints;
        count += 1;
      } catch (err) {
        if (err.response?.status !== 409) setError(err.apiMessage || "Chưa nhận được, em thử lại nhé");
      }
    }
    setClaiming(false);
    if (count > 0) {
      setReady([]);
      setGot({ total, count });
      refreshUser().catch(() => {}); // cập nhật số điểm trên thanh đầu trang
      window.dispatchEvent(new Event("missions-claimed"));
    }
  }

  // z-[85]: nằm dưới bảng quà điểm danh, đóng bảng đó xong thì tới bảng này.
  return createPortal(
    <Overlay onClose={close} label="Hoàn thành nhiệm vụ" className="fixed inset-0 z-[85] flex items-center justify-center bg-[#0b2340]/55 p-4 backdrop-blur-sm" onClick={close}>
      <div className="relative max-h-full w-full max-w-sm animate-pop-in overflow-y-auto rounded-[1.5rem] bg-white px-6 pb-7 pt-8 text-center shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <Confetti burst={got ? got.count : ready.length} count={18} />
        <Img3D name="trophy" className="mx-auto h-24 w-24 drop-shadow-[0_12px_16px_rgba(11,35,64,0.25)]" />
        {got ? (
          <>
            <p className="mt-2 text-sm font-extrabold uppercase tracking-wider text-amber-500">Đã nhận thưởng</p>
            <p className="mt-1 font-display text-5xl font-black text-[#0b2340]">+{got.total}</p>
            <p className="font-bold text-slate-500">điểm thưởng đã vào túi của em</p>
            <button type="button" onClick={close} className="mt-6 w-full rounded-full bg-primary py-3 font-display text-lg font-black text-white shadow-[0_4px_0_0_#1d4ed8] transition hover:-translate-y-0.5">
              Tuyệt quá!
            </button>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm font-extrabold uppercase tracking-wider text-amber-500">Hoàn thành nhiệm vụ</p>
            <ul className="mt-3 space-y-2">
              {ready.map((m) => (
                <li key={m._id} className="flex items-center justify-between gap-3 rounded-xl bg-green-50 px-3 py-2 text-left text-sm font-extrabold text-[#0b2340]">
                  <span className="min-w-0 break-words">{m.title}</span>
                  <span className="shrink-0 text-sky-600">+{m.rewardPoints}</span>
                </li>
              ))}
            </ul>
            {error && <p className="mt-3 text-sm font-bold text-red-500">{error}</p>}
            <button type="button" disabled={claiming} onClick={claimAll} className="mt-5 w-full rounded-full bg-primary py-3 font-display text-lg font-black text-white shadow-[0_4px_0_0_#1d4ed8] transition hover:-translate-y-0.5 disabled:opacity-60">
              {claiming ? "Đang nhận..." : `Nhận thưởng +${ready.reduce((s, m) => s + m.rewardPoints, 0)}`}
            </button>
            <button type="button" onClick={close} className="mt-2 w-full py-2 text-sm font-extrabold text-slate-400 hover:text-slate-600">
              Để sau
            </button>
          </>
        )}
      </div>
    </Overlay>,
    document.body
  );
}
