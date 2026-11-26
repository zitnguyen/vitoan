import { Link } from "react-router-dom";
import { Img3D } from "../../lib/icons3d.jsx";
import { cn } from "../../lib/utils";

// Khoá icon của thông báo → icon vẽ + màu nền ô icon. Dữ liệu cũ còn emoji thì đổi sang khoá tương ứng.
const ICONS = {
  swords: { name: "sword", tile: "bg-violet-100 text-violet-600" },
  trophy: { name: "trophy", tile: "bg-amber-100 text-amber-600" },
  draw: { name: "handshake", tile: "bg-sky-100 text-sky-600" },
  lose: { name: "pennant", tile: "bg-rose-100 text-rose-500" },
  medal: { name: "medal", tile: "bg-amber-100 text-amber-600" },
  gift: { name: "gift", tile: "bg-pink-100 text-pink-600" },
  fire: { name: "fire", tile: "bg-orange-100 text-orange-500" },
  megaphone: { name: "megaphone", tile: "bg-orange-100 text-orange-500" },
  party: { name: "party", tile: "bg-pink-100 text-pink-600" },
  books: { name: "books", tile: "bg-sky-100 text-sky-600" },
  star: { name: "star", tile: "bg-amber-100 text-amber-500" },
  clock: { name: "clock", tile: "bg-sky-100 text-sky-600" },
  bell: { name: "bell", tile: "bg-amber-100 text-amber-600" },
};
const LEGACY = { "⚔️": "swords", "⚔": "swords", "🏆": "trophy", "🤝": "draw", "💪": "lose", "🎁": "gift", "🔥": "fire", "📢": "megaphone", "🎉": "party", "📚": "books", "⭐": "star", "⏰": "clock", "🔔": "bell" };

export function noticeIcon(key) {
  return ICONS[key] || ICONS[LEGACY[key]] || ICONS.bell;
}

export const BROADCAST_ICONS = [
  { key: "megaphone", label: "Thông báo" },
  { key: "party", label: "Chúc mừng" },
  { key: "gift", label: "Quà" },
  { key: "books", label: "Học tập" },
  { key: "swords", label: "Đấu trường" },
  { key: "star", label: "Nổi bật" },
  { key: "trophy", label: "Thành tích" },
  { key: "clock", label: "Nhắc lịch" },
];

export function NoticeIcon({ icon, className = "h-10 w-10" }) {
  const ic = noticeIcon(icon);
  return (
    <span className={cn("flex shrink-0 items-center justify-center rounded-xl", ic.tile, className)}>
      <Img3D name={ic.name} className="h-[55%] w-[55%] text-current" />
    </span>
  );
}

export function timeAgo(date) {
  const m = Math.floor((Date.now() - new Date(date).getTime()) / 60000);
  if (m < 1) return "vừa xong";
  if (m < 60) return `${m} phút trước`;
  if (m < 1440) return `${Math.floor(m / 60)} giờ trước`;
  if (m < 2880) return "hôm qua";
  if (m < 10080) return `${Math.floor(m / 1440)} ngày trước`;
  return new Date(date).toLocaleDateString("vi-VN");
}

const RESULT = {
  win: { label: "Thắng", cls: "bg-emerald-100 text-emerald-700" },
  lose: { label: "Thua", cls: "bg-rose-100 text-rose-600" },
  draw: { label: "Hoà", cls: "bg-sky-100 text-sky-700" },
};

// Bảng tỉ số "Em – Bạn" cho thông báo kết quả trận.
function ScoreLine({ meta }) {
  const r = RESULT[meta.result];
  const mine = meta.result === "win";
  const theirs = meta.result === "lose";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
      {r && <span className={cn("rounded-full px-2 py-0.5 text-xs font-black", r.cls)}>{r.label}</span>}
      <span className="inline-flex items-center overflow-hidden rounded-lg ring-1 ring-slate-200">
        <span className={cn("px-2 py-0.5 font-bold", mine ? "bg-emerald-50 text-emerald-700" : "text-slate-600")}>Em {meta.myScore}</span>
        <span className="bg-slate-100 px-1.5 py-0.5 text-xs font-bold text-slate-400">–</span>
        <span className={cn("max-w-[9rem] truncate px-2 py-0.5 font-bold", theirs ? "bg-rose-50 text-rose-600" : "text-slate-600")}>
          {meta.theirScore} {meta.opponentName}
        </span>
      </span>
      {meta.ratingGain > 0 && <span className="text-xs font-bold text-violet-600">+{meta.ratingGain} điểm xếp hạng</span>}
    </div>
  );
}

// Nút hành động theo loại thông báo: nhận thách đấu / phục thù / thách đấu lại.
// Lời mời đã đóng (đã đấu, bị huỷ, hết hạn) thì không hiện nút nữa.
function inviteClosed(m) {
  return m.closed || (m.expiresAt && new Date(m.expiresAt).getTime() < Date.now());
}

function actionOf(n) {
  const m = n.meta || {};
  if (m.kind === "challenge-in") return inviteClosed(m) ? null : { to: "/dau-truong#thach-dau-cho-em", label: "Trả lời thách đấu" };
  if ((m.kind === "duel-result" || m.kind === "forfeit") && m.opponentId) {
    return { to: `/dau-truong?thach=${m.opponentId}`, label: m.result === "lose" ? "Phục thù" : "Thách đấu lại" };
  }
  if (m.kind === "challenge-closed") {
    return m.reason === "expired" && m.opponentId ? { to: `/dau-truong?thach=${m.opponentId}`, label: "Thách lại" } : { to: "/dau-truong", label: "Thách bạn khác" };
  }
  return null;
}

/**
 * Một dòng thông báo. compact = trong chuông thông báo (gọn), ngược lại là thẻ đầy đủ ở trang Đấu trường.
 * onOpen: bấm vào thông báo (đánh dấu đã đọc + mở liên kết).
 */
export default function NoticeItem({ n, compact = false, onOpen }) {
  const unread = n.live || !n.read;
  const meta = n.meta || {};
  const action = actionOf(n);
  // Ở kết quả trận đã có bảng tỉ số → ẩn câu "Em x – y bạn" lặp lại trong nội dung, chỉ giữ phần giải thích.
  let body = n.body || "";
  if (meta.kind === "duel-result") {
    if (meta.subject && body.startsWith(`${meta.subject} · `)) body = body.slice(meta.subject.length + 3);
    const scoreText = `Em ${meta.myScore} – ${meta.theirScore} ${meta.opponentName} câu đúng.`;
    if (body.startsWith(scoreText)) body = body.slice(scoreText.length);
    body = body.replace(/\s*\+\d+ điểm xếp hạng\.$/, "").trim();
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(n)}
      onKeyDown={(e) => (e.key === "Enter" ? onOpen?.(n) : null)}
      className={cn(
        "flex w-full cursor-pointer items-start gap-3 text-left transition",
        compact ? "rounded-xl px-3 py-2.5 hover:bg-slate-50" : "rounded-2xl px-4 py-3.5 ring-1 hover:ring-slate-300",
        !compact && (unread ? "bg-white ring-violet-200" : "bg-slate-50 ring-transparent"),
        compact && unread && "bg-primary/5"
      )}
    >
      <NoticeIcon icon={n.icon} className={compact ? "h-10 w-10" : "h-11 w-11"} />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-bold leading-snug text-slate-800">{n.title}</p>
        {meta.kind === "duel-result" && <ScoreLine meta={meta} />}
        {meta.subject && meta.kind === "duel-result" && <p className="mt-1 text-xs font-semibold text-slate-400">{meta.live ? "Đấu trực tiếp" : "Thách đấu"} · {meta.subject}</p>}
        {body && <p className={cn("text-sm text-slate-500", meta.kind === "duel-result" ? "mt-1" : "mt-0.5")}>{body}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-3">
          {!n.live && n.createdAt && <span className="text-xs font-semibold text-slate-400">{timeAgo(n.createdAt)}</span>}
          {meta.kind === "challenge-in" && inviteClosed(meta) && <span className="text-xs font-semibold text-slate-400">Lời mời đã đóng</span>}
          {action && (
            <Link
              to={action.to}
              onClick={(e) => {
                e.stopPropagation();
                onOpen?.(n, { navigate: false });
              }}
              className="rounded-full bg-violet-600 px-3 py-1 text-xs font-black text-white transition hover:bg-violet-700"
            >
              {action.label}
            </Link>
          )}
        </div>
      </div>
      {unread && <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-rose-500" aria-label="Chưa đọc" />}
    </div>
  );
}
