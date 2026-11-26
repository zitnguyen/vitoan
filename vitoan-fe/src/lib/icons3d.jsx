// Bộ icon minh hoạ của ViToan: Phosphor Icons (MIT — https://phosphoricons.com), kiểu "duotone" (2 tông).
// Hình vẽ chép sẵn trong phosphorPaths.js (không cần cài gói npm).
// Mỗi tên ứng với một icon + màu mặc định; truyền class màu (text-…) để đổi màu theo ngữ cảnh.
import { PHOSPHOR } from "./phosphorPaths.js";

const ICONS = {
  trophy: ["Trophy", "text-amber-500"],
  books: ["Books", "text-sky-600"],
  robot: ["Robot", "text-violet-500"],
  gift: ["Gift", "text-pink-500"],
  abacus: ["MathOperations", "text-emerald-600"],
  ruler: ["Ruler", "text-amber-600"],
  pencil: ["Pencil", "text-orange-500"],
  openBook: ["BookOpen", "text-sky-600"],
  crown: ["Crown", "text-amber-500"],
  star: ["Star", "text-amber-400"],
  cap: ["GraduationCap", "text-slate-700"],
  chart: ["ChartBar", "text-sky-600"],
  laptop: ["Laptop", "text-slate-600"],
  phone: ["DeviceMobile", "text-slate-600"],
  numbers: ["MathOperations", "text-emerald-600"],
  letters: ["TextAa", "text-sky-600"],
  speaker: ["SpeakerHigh", "text-sky-600"],
  target: ["Target", "text-rose-500"],
  medal: ["Medal", "text-amber-500"],
  sunflower: ["Flower", "text-amber-500"],
  blossom: ["Flower", "text-pink-400"],
  cloud: ["Cloud", "text-sky-300"],
  party: ["Confetti", "text-pink-500"],
  bulb: ["Lightbulb", "text-amber-500"],
  shield: ["ShieldCheck", "text-emerald-600"],
  hourglass: ["Hourglass", "text-amber-600"],
  heart: ["Heart", "text-rose-500"],
  game: ["GameController", "text-violet-500"],
  rocket: ["Rocket", "text-orange-500"],
  memo: ["Note", "text-sky-600"],
  hundred: ["SealCheck", "text-rose-500"],
  sparkles: ["Sparkle", "text-amber-400"],
  fire: ["Fire", "text-orange-500"],
  gem: ["Diamond", "text-sky-500"],
  calendar: ["CalendarDots", "text-sky-600"],
  check: ["CheckCircle", "text-green-500"],
  lock: ["Lock", "text-slate-500"],
  brain: ["Brain", "text-pink-500"],
  chat: ["ChatCircleDots", "text-emerald-600"],
  clipboard: ["ClipboardText", "text-violet-500"],
  puzzle: ["PuzzlePiece", "text-violet-500"],
  glowStar: ["Star", "text-amber-400"],
  flag: ["Flag", "text-rose-500"],
  chartUp: ["ChartLineUp", "text-emerald-600"],
  cross: ["XCircle", "text-rose-500"],
  warning: ["Warning", "text-amber-500"],
  user: ["User", "text-slate-600"],
  users: ["Users", "text-slate-600"],
  info: ["Info", "text-sky-500"],
  key: ["Key", "text-amber-600"],
  newspaper: ["Newspaper", "text-teal-600"],
  muscle: ["Barbell", "text-orange-500"],
  clock: ["Alarm", "text-sky-600"],
  desktop: ["Desktop", "text-slate-600"],
  sun: ["Sun", "text-amber-500"],
  shop: ["Storefront", "text-pink-500"],
  smile: ["Smiley", "text-amber-500"],
  shirt: ["TShirt", "text-violet-500"],
  pin: ["MapPin", "text-rose-500"],
  mail: ["Envelope", "text-sky-600"],
  question: ["Question", "text-violet-500"],
  house: ["House", "text-emerald-600"],
  compass: ["Compass", "text-sky-600"],
  inbox: ["Tray", "text-slate-500"],
  package: ["Package", "text-amber-700"],
  video: ["FilmSlate", "text-rose-500"],
  goldMedal: ["Medal", "text-amber-500"],
  militaryMedal: ["MedalMilitary", "text-amber-600"],
  scroll: ["Scroll", "text-amber-700"],
  notepad: ["Notepad", "text-sky-600"],
  writing: ["PencilLine", "text-orange-500"],
  thumbsUp: ["ThumbsUp", "text-emerald-600"],
  thumbsDown: ["ThumbsDown", "text-rose-500"],
  ear: ["Ear", "text-amber-600"],
  camera: ["Camera", "text-slate-600"],
  hourglassRun: ["HourglassMedium", "text-amber-600"],
  seedling: ["Plant", "text-emerald-500"],
  sunCloud: ["CloudSun", "text-amber-500"],
  rainbow: ["Rainbow", "text-violet-500"],
  balloon: ["Balloon", "text-rose-500"],
  palette: ["Palette", "text-pink-500"],
  picture: ["Image", "text-sky-600"],
  label: ["Tag", "text-violet-500"],
  ticket: ["Ticket", "text-pink-500"],
  megaphone: ["Megaphone", "text-orange-500"],
  handshake: ["Handshake", "text-sky-600"],
  bell: ["Bell", "text-amber-500"],
  sword: ["Sword", "text-violet-500"],
  pennant: ["FlagPennant", "text-rose-500"],
  rematch: ["ArrowCounterClockwise", "text-rose-500"],
};

const HAS_COLOR = /(^|\s)(text-(?!(xs|sm|base|lg|xl|\d|caption|body|h\d|center|left|right|justify|start|end|ellipsis|clip|wrap|nowrap|balance|pretty)\b)[a-z]+(-\d+)?|text-\[#[0-9a-fA-F]+\]|text-white|text-current|text-inherit)(\/\d+)?(?=\s|$)/;

// Nền ô màu cho icon lớn (viết đủ tên lớp để Tailwind tạo được CSS).
const TILE = {
  "text-amber-400": "bg-gradient-to-br from-amber-300 to-amber-500",
  "text-amber-500": "bg-gradient-to-br from-amber-400 to-orange-500",
  "text-amber-600": "bg-gradient-to-br from-amber-500 to-orange-600",
  "text-amber-700": "bg-gradient-to-br from-amber-600 to-amber-800",
  "text-emerald-500": "bg-gradient-to-br from-emerald-400 to-emerald-600",
  "text-emerald-600": "bg-gradient-to-br from-emerald-500 to-teal-600",
  "text-green-500": "bg-gradient-to-br from-green-400 to-green-600",
  "text-orange-500": "bg-gradient-to-br from-orange-400 to-rose-500",
  "text-pink-400": "bg-gradient-to-br from-pink-300 to-pink-500",
  "text-pink-500": "bg-gradient-to-br from-pink-400 to-rose-500",
  "text-rose-500": "bg-gradient-to-br from-rose-400 to-rose-600",
  "text-sky-300": "bg-gradient-to-br from-sky-300 to-sky-500",
  "text-sky-500": "bg-gradient-to-br from-sky-400 to-blue-500",
  "text-sky-600": "bg-gradient-to-br from-sky-500 to-blue-600",
  "text-slate-500": "bg-gradient-to-br from-slate-400 to-slate-600",
  "text-slate-600": "bg-gradient-to-br from-slate-500 to-slate-700",
  "text-slate-700": "bg-gradient-to-br from-slate-600 to-slate-800",
  "text-teal-600": "bg-gradient-to-br from-teal-500 to-cyan-600",
  "text-violet-500": "bg-gradient-to-br from-violet-400 to-indigo-500",
};

// Cỡ icon (theo lớp h-… / w-…): từ h-7 (28px) trở lên coi là icon lớn → vẽ trong ô màu.
function isLarge(className) {
  if (/(^|\s)[hw]-full(\s|$)/.test(className)) return true;
  const m = className.match(/(?:^|\s)(?:[a-z0-9:[\]-]+:)?h-(\d+(?:\.5)?)(?=\s|$)/) || className.match(/(?:^|\s)w-(\d+(?:\.5)?)(?=\s|$)/);
  return m ? Number(m[1]) >= 7 : false;
}

function Svg({ icon, weight, className, style, alt }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 256 256"
      width="1em"
      height="1em"
      fill="currentColor"
      role={alt ? "img" : undefined}
      aria-hidden={alt ? undefined : true}
      aria-label={alt || undefined}
      className={className}
      style={style}
      dangerouslySetInnerHTML={{ __html: PHOSPHOR[icon][weight] || PHOSPHOR[icon].fill }}
    />
  );
}

// Giữ tên Img3D để không phải sửa nơi gọi; nay vẽ icon vector Phosphor (kiểu đặc).
// • Icon lớn, không chỉ định màu → icon trắng trong ô vuông bo tròn tô màu (kiểu icon ứng dụng).
// • Icon nhỏ hoặc có lớp màu (text-…) → icon đặc theo màu đó.
export function Img3D({ name, className = "", style, alt = "", weight = "fill" }) {
  const entry = ICONS[name];
  if (!entry) return null;
  const [icon, color] = entry;
  const explicit = HAS_COLOR.test(className);
  if (!explicit && isLarge(className)) {
    return (
      <span
        aria-hidden={alt ? undefined : true}
        className={`pointer-events-none inline-flex shrink-0 select-none items-center justify-center rounded-[28%] shadow-[inset_0_-3px_0_rgba(0,0,0,0.12),0_4px_10px_-4px_rgba(11,35,64,0.35)] ${TILE[color] || TILE["text-sky-600"]} ${className}`}
        style={style}
      >
        <Svg icon={icon} weight={weight} alt={alt} className="h-[58%] w-[58%] text-white" />
      </span>
    );
  }
  return (
    <Svg
      icon={icon}
      weight={weight}
      alt={alt}
      className={`pointer-events-none inline-block shrink-0 select-none ${explicit ? "" : color} ${className}`}
      style={style}
    />
  );
}

export function hasIcon(name) {
  return !!ICONS[name];
}
