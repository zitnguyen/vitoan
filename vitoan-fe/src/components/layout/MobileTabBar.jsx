// Thanh điều hướng dưới đáy cho điện thoại và cửa sổ hẹp: bốn việc chính, bấm một chạm bằng ngón cái.
// "Học" và "Thưởng" mở bảng chọn ngay phía trên thanh.
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { BookOpen, Gift, Gamepad2 } from "../ui/icons.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { cn } from "../../lib/utils";
import { HOME_ITEM, REVIEW_ITEM, TEST_ITEM, PROGRESS_ITEM, ARENA_GROUP, REWARD_GROUP, studyGroup } from "./navConfig.js";

export default function MobileTabBar() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(null); // "study" | "arena" | "reward"

  useEffect(() => setOpen(null), [pathname]);
  if (!user) return null;

  const tabs = [
    HOME_ITEM,
    { key: "study", label: "Học", Icon: BookOpen, color: "text-sky-500", match: studyGroup(user).match, items: [...studyGroup(user).items, REVIEW_ITEM, TEST_ITEM, PROGRESS_ITEM] },
    { key: "arena", label: "Đấu trường", Icon: Gamepad2, color: "text-rose-500", items: ARENA_GROUP.items },
    { key: "reward", label: "Thưởng", Icon: Gift, color: "text-orange-500", items: REWARD_GROUP.items },
  ];
  const sheet = tabs.find((t) => t.key && t.key === open);

  return (
    <div className="lg:hidden">
      {sheet && <button type="button" aria-label="Đóng bảng chọn" onClick={() => setOpen(null)} className="fixed inset-0 z-30 cursor-default bg-slate-900/30" />}
      <nav aria-label="Menu chính" className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-16px_rgba(11,35,64,0.35)]">
        {sheet && (
          <div className="absolute inset-x-0 bottom-full mx-auto max-w-lg px-3 pb-2">
            <div className="space-y-1 rounded-3xl bg-white p-2 shadow-elevation-3">
              {sheet.items.map((it) => (
                <Link key={it.label} to={it.to} onClick={() => setOpen(null)} className={cn("flex items-center gap-3 rounded-2xl px-3 py-2.5", it.match.test(pathname) ? "bg-primary/10" : "active:bg-slate-100")}>
                  <it.Icon className={cn("h-8 w-8 shrink-0", it.color)} />
                  <span className="min-w-0">
                    <span className="block font-display text-base font-black text-slate-800">{it.label}</span>
                    <span className="block text-xs font-semibold text-slate-500">{it.hint}</span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}
        <ul className="mx-auto grid h-16 max-w-lg grid-cols-4">
          {tabs.map((t) => {
            const active = t.key ? open === t.key || t.items.some((i) => i.match.test(pathname)) || (t.match && t.match.test(pathname)) : !open && t.match.test(pathname);
            const inner = (
              <>
                <span className={cn("flex h-8 w-14 items-center justify-center rounded-full transition", active && "bg-primary/15")}>
                  <t.Icon className={cn("h-6 w-6", t.color)} />
                </span>
                <span className={cn("text-xs font-extrabold", active ? "text-primary" : "text-slate-500")}>{t.label}</span>
              </>
            );
            const cls = "flex h-full w-full flex-col items-center justify-center gap-0.5 active:scale-[0.96]";
            return (
              <li key={t.label}>
                {t.key ? (
                  <button type="button" aria-expanded={open === t.key} onClick={() => setOpen((o) => (o === t.key ? null : t.key))} className={cls}>
                    {inner}
                  </button>
                ) : (
                  <Link to={t.to} onClick={() => setOpen(null)} className={cls}>
                    {inner}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
