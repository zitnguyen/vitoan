import { cn } from "../../lib/utils";
import { Img3D } from "../../lib/icons3d.jsx";

export const TIER_COLOR = { bronze: "text-amber-700", silver: "text-slate-400", gold: "text-amber-400", platinum: "text-cyan-400", diamond: "text-sky-400", master: "text-violet-500" };

export const TIER_BY_NAME = { "Đồng": "bronze", "Bạc": "silver", "Vàng": "gold", "Bạch kim": "platinum", "Kim cương": "diamond", "Cao thủ": "master" };

export function TierIcon({ tier, className = "h-6 w-6" }) {
  const key = TIER_COLOR[tier?.key] ? tier.key : TIER_BY_NAME[tier?.name];
  return <Img3D name="medal" className={cn(className, TIER_COLOR[key] || "text-amber-500")} />;
}

export const RANK_COLOR = ["text-amber-400", "text-slate-400", "text-amber-700"];

export const LETTERS = ["A", "B", "C", "D", "E", "F"];

export const NEXT_DELAY = 1500;

export const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export function countdownText(endsAt) {
  const ms = new Date(endsAt).getTime() - Date.now();
  if (ms <= 0) return "chưa tới 1 phút";
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  if (d > 0) return `${d} ngày ${h} giờ`;
  if (h > 0) return `${h} giờ ${m} phút`;
  return `${Math.max(1, m)} phút`;
}

// Trạng thái một lời thách đấu trong mục "Thách đấu của em".
export function challengeStatus(c) {
  if (c.status === "done") {
    const r = c.result === "win" ? "Thắng" : c.result === "lose" ? "Thua" : "Hoà";
    return c.forfeit ? `${r} · ${c.result === "win" ? "bạn ấy bỏ dở" : "em bỏ dở"}` : r;
  }
  if (c.status === "open") return c.iAmCreator ? `Chờ ${c.direct ? "bạn ấy" : "cả lớp"} nhận lời · còn ${countdownText(c.expiresAt)}` : `Chờ em trả lời · còn ${countdownText(c.expiresAt)}`;
  if (c.status === "accepted") return c.iAmCreator ? "Bạn ấy đang chơi" : `Em đang chơi dở · hạn ${countdownText(c.expiresAt)}`;
  if (c.status === "declined") return c.iAmCreator ? "Bạn ấy đã từ chối" : "Em đã từ chối";
  if (c.status === "expired") return c.live ? "Không có kết quả · cả hai chưa chơi xong" : "Hết hạn, chưa ai nhận";
  if (c.status === "cancelled") return "Đã huỷ lời mời";
  return "";
}

export const STATUS_ICON = { open: "clock", accepted: "swords", declined: "lose", expired: "clock", cancelled: "clock" };
