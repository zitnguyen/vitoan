import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Home,
  ChevronDown,
  User,
  History,
  ShieldCheck,
  LogOut,
  Mail,
  Gem,
  GraduationCap,
  Trophy,
  Target,
  Gift,
  Newspaper,
  Menu,
  X,
  Bot,
  Award,
  Gamepad2,
  BarChart3,
  BookOpen,
  ClipboardCheck,
} from "../ui/icons.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { gradeService } from "../../api/services";
import OwlMascot from "../illustrations/OwlMascot.jsx";
import { cn } from "../../lib/utils";
import { isStaff } from "../../lib/roles.js";
import UserAvatar from "../common/UserAvatar.jsx";
import NotificationBell from "../../modules/notifications/NotificationBell.jsx";
import UserName from "../common/UserName.jsx";
import { assetUrl } from "../../lib/assetUrl.js";

const NAV_LINKS = [{ to: "/", label: "Trang chủ" }, { to: "/#vi-sao", label: "Vì sao chọn ViToan" }];
// Menu của khách trên trang chủ: nhảy tới các khối của trang giới thiệu
const GUEST_LINKS = [
  { to: "/#chon-lop", label: "Chương trình học" },
  { to: "/#vinh-danh", label: "Bảng vàng" },
  { to: "/#lo-trinh", label: "Lộ trình" },
  { to: "/#vi-sao", label: "Vì sao chọn" },
  { to: "/tin-tuc", label: "Tin tức" },
];

// Menu chính khi đã đăng nhập: chỉ giữ việc bé làm hằng ngày ở thanh trên;
// phần thưởng và theo dõi gom vào "Của em" để thanh menu không quá dài.
const STUDY_ITEMS = [
  { to: "/on-tap", label: "Ôn tập", Icon: BookOpen, color: "text-pink-500" },
  { to: "/kiem-tra", label: "Kiểm tra", Icon: ClipboardCheck, color: "text-violet-500" },
  { to: "/dau-truong", label: "Đấu trường", Icon: Gamepad2, color: "text-rose-500" },
  { to: "/nhiem-vu", label: "Nhiệm vụ", Icon: Target, color: "text-orange-500" },
  { to: "/doi-qua", label: "Đổi quà", Icon: Gift, color: "text-pink-500" },
];
const AI_ITEM = { to: "/ban-dong-hanh", label: "Trợ lý AI", Icon: Bot, color: "text-primary" };
const MORE_ITEMS = [
  { to: "/thanh-tich", label: "Thành tích", Icon: Award, color: "text-amber-500" },
  { to: "/xep-hang", label: "Xếp hạng", Icon: Trophy, color: "text-amber-500" },
  { to: "/thong-ke", label: "Thống kê", Icon: BarChart3, color: "text-secondary" },
  { to: "/tin-tuc", label: "Tin tức", Icon: Newspaper, color: "text-teal-500" },
];
const TOP_NAV_ITEMS = [...STUDY_ITEMS, ...MORE_ITEMS];

const MAIN_NAV_ITEMS = TOP_NAV_ITEMS;

const navItemClass = (active) =>
  cn(
    "flex select-none items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-2 font-bold transition duration-150 active:scale-[0.96]",
    active
      ? "bg-primary text-white shadow-[0_6px_14px_-6px_rgba(37,99,235,0.75)]"
      : "text-slate-600 hover:bg-primary/10 hover:text-primary active:bg-primary/20"
  );

// Màu số lớp (giống trang "Chọn lớp")
const GRADE_NUM = ["from-emerald-400 to-green-500", "from-sky-400 to-blue-500", "from-amber-400 to-orange-500", "from-violet-400 to-purple-500", "from-pink-400 to-rose-500"];

function GradesDropdown({ activeGrade }) {
  const { pathname } = useLocation();
  const inLearning = /^\/(lop|bai|luyen-tap)\b/.test(pathname);
  const [open, setOpen] = useState(false);
  const [grades, setGrades] = useState([]);
  const ref = useRef(null);

  useEffect(() => {
    gradeService.list().then((res) => setGrades(res.data));
  }, []);

  useEffect(() => {
    function handleClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div ref={ref} className="relative">
      <div className={cn(navItemClass(inLearning || open), "gap-0.5 pr-1.5")}>
      {activeGrade ? (
        <Link to={`/lop/${activeGrade.slug}/toan`} className="whitespace-nowrap">
          Học
        </Link>
      ) : (
        <button type="button" onClick={() => setOpen((o) => !o)} className="whitespace-nowrap">
          Học
        </button>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Đổi lớp"
        className={cn("flex h-6 w-6 items-center justify-center rounded-full", inLearning || open ? "text-white/90" : "text-slate-400")}
      >
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      </div>
      {open && (
        <div className="absolute left-1/2 top-full mt-2 w-64 -translate-x-1/2 rounded-2xl bg-white p-2.5 shadow-[0_24px_60px_-20px_rgba(11,35,64,0.45)]">
          <p className="px-1.5 pb-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">Chọn lớp để vào học</p>
          <div className="grid grid-cols-3 gap-1">
            {grades.filter((g) => !activeGrade || g._id === activeGrade._id).map((grade, idx) => {
              const num = GRADE_NUM[idx % GRADE_NUM.length];
              const isActive = activeGrade?._id === grade._id;
              return (
                <Link
                  key={grade._id}
                  to={`/lop/${grade.slug}/toan`}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-xl p-1.5 transition hover:bg-slate-50",
                    isActive && "bg-primary/10 ring-2 ring-primary/30"
                  )}
                >
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-display text-base font-black text-white shadow ${num}`}>
                    {grade.order || idx + 1}
                  </span>
                  <span className="text-xs font-bold text-slate-700">{grade.name}</span>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function MoreDropdown() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const active = MORE_ITEMS.some((i) => pathname.startsWith(i.to));

  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  useEffect(() => setOpen(false), [pathname]);

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={cn(navItemClass(active || open), "pr-2")}>
        Của em <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-2 w-60 rounded-2xl bg-white p-2 shadow-[0_24px_60px_-20px_rgba(11,35,64,0.45)] ring-1 ring-slate-100">
          {MORE_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => cn("flex items-center gap-3 rounded-xl px-3 py-2.5 font-bold transition hover:bg-slate-50", isActive ? "bg-primary/10 text-primary" : "text-slate-700")}
            >
              <item.Icon className={cn("h-6 w-6 shrink-0", item.color)} /> {item.label}
            </NavLink>
          ))}
        </div>
      )}
    </div>
  );
}

function UserMenu({ user, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const menuItemClass =
    "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-primary";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Tài khoản"
        className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2.5 transition hover:bg-slate-50"
      >
        <UserAvatar user={user} size="h-9 w-9" decoSize="text-xs" />
        <span className="hidden max-w-[120px] truncate text-sm font-semibold text-slate-700 min-[1760px]:inline">
          {user.fullName}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-2 w-72 rounded-2xl bg-white p-2 shadow-elevation-3">
          <div className="flex items-center gap-3 border-b border-slate-100 p-2.5 pb-3">
            <UserAvatar user={user} size="h-12 w-12" decoSize="text-sm" />
            <div className="min-w-0">
              <UserName user={user} className="whitespace-normal break-words" />
              <p className="truncate text-caption text-slate-400">@{user.username}</p>
            </div>
          </div>
          <div className="mt-1.5 space-y-0.5">
            <Link to="/ho-so" onClick={() => setOpen(false)} className={menuItemClass}>
              <User className="h-6 w-6" /> Hồ sơ cá nhân
            </Link>
            {user.role === "Student" && (
              <Link to="/lich-su" onClick={() => setOpen(false)} className={menuItemClass}>
                <History className="h-6 w-6" /> Lịch sử làm bài
              </Link>
            )}
            {isStaff(user) && (
              <Link to="/admin" onClick={() => setOpen(false)} className={menuItemClass}>
                <ShieldCheck className="h-6 w-6" /> Trang quản trị
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className={cn(menuItemClass, "w-full text-red-500 hover:bg-red-50 hover:text-red-600")}
            >
              <LogOut className="h-4 w-4" /> Đăng xuất
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MobileMenu({ user, onLogout, onClose }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [grades, setGrades] = useState([]);

  useEffect(() => {
    gradeService.list().then((res) => setGrades(res.data));
  }, []);

  function go(to) {
    onClose();
    navigate(to);
  }

  const itemClass =
    "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-600 transition duration-150 hover:bg-primary/10 hover:text-primary active:scale-[0.96]";
  const TILE_BG = ["bg-violet-50", "bg-amber-50", "bg-orange-50", "bg-sky-50", "bg-pink-50", "bg-emerald-50", "bg-teal-50"];

  return (
    <div className={cn("mt-2 rounded-[1.25rem] bg-white shadow-[0_20px_50px_-20px_rgba(11,35,64,0.4)] xl:hidden", user && "mx-3 mb-3 sm:mx-6")}>
      <div className="max-h-[calc(100vh-96px)] overflow-y-auto px-4 py-4">
        <button type="button" onClick={() => go("/")} className={cn(itemClass, "w-full text-base")}>
          <Home className="h-6 w-6" /> Trang chủ
        </button>

        <p className="mt-3 px-3 text-xs font-extrabold uppercase tracking-wider text-slate-400">Vào học</p>
        <div className="mt-2 grid grid-cols-5 gap-2 px-1">
          {grades.map((grade, idx) => (
            <button
              key={grade._id}
              type="button"
              onClick={() => go(`/lop/${grade.slug}/toan`)}
              className="flex flex-col items-center gap-1 rounded-2xl p-2 transition duration-150 hover:bg-slate-50 active:scale-[0.96]"
            >
              <span className={`flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br font-display text-xl font-black text-white shadow ${GRADE_NUM[idx % GRADE_NUM.length]}`}>
                {grade.order || idx + 1}
              </span>
              <span className="text-xs font-extrabold text-slate-600">{grade.name}</span>
            </button>
          ))}
        </div>

        {user && (
          <>
            <p className="mt-4 px-3 text-xs font-extrabold uppercase tracking-wider text-slate-400">Chức năng</p>
            <div className="mt-2 grid grid-cols-3 gap-2 px-1 sm:grid-cols-4">
              {MAIN_NAV_ITEMS.map((item, i) => (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => go(item.to)}
                  className={cn(
                    "flex flex-col items-center gap-1.5 rounded-2xl px-2 py-3 text-center transition duration-150 hover:-translate-y-0.5 active:scale-[0.96]",
                    TILE_BG[i % TILE_BG.length],
                    pathname.startsWith(item.to) && "ring-2 ring-primary"
                  )}
                >
                  <item.Icon className="h-9 w-9" />
                  <span className="text-xs font-extrabold leading-tight text-slate-700">{item.label}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {!user && (
          <button type="button" onClick={() => go(NAV_LINKS[1].to)} className={cn(itemClass, "mt-2 w-full")}>
            {NAV_LINKS[1].label}
          </button>
        )}

        <div className="mt-3 border-t border-slate-100 pt-3">
          {user ? (
            <div className="space-y-0.5">
              <button type="button" onClick={() => go("/ho-so")} className={cn(itemClass, "w-full")}>
                <User className="h-6 w-6" /> Hồ sơ cá nhân
              </button>
              {user.role === "Student" && (
                <button type="button" onClick={() => go("/lich-su")} className={cn(itemClass, "w-full")}>
                  <History className="h-6 w-6" /> Lịch sử làm bài
                </button>
              )}
              {isStaff(user) && (
                <button type="button" onClick={() => go("/admin")} className={cn(itemClass, "w-full")}>
                  <ShieldCheck className="h-6 w-6" /> Trang quản trị
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLogout();
                }}
                className={cn(itemClass, "w-full text-red-500 hover:bg-red-50 hover:text-red-600")}
              >
                <LogOut className="h-4 w-4" /> Đăng xuất
              </button>
            </div>
          ) : (
            <div className="flex gap-3 px-1">
              <button
                type="button"
                onClick={() => go("/dang-nhap")}
                className="flex-1 rounded-full py-2.5 text-sm font-extrabold text-slate-700 ring-1 ring-slate-200 hover:text-primary hover:ring-primary/40"
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => go("/dang-ky")}
                className="flex-1 rounded-full bg-primary py-2.5 text-sm font-extrabold text-white shadow-[0_4px_0_0_#1d4ed8]"
              >
                Trải nghiệm ngay
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function SiteHeader() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const guestLanding = !user && pathname === "/";
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [user]);

  async function handleLogout() {
    await logout();
    navigate("/");
  }

  return (
    <header
      className={cn(
        "z-30",
        !user && "px-3 pt-3 sm:px-6",
        guestLanding ? "fixed inset-x-0 top-0" : "sticky top-0",
        user && "border-b border-white/60 bg-white/55 shadow-[0_8px_30px_-18px_rgba(11,35,64,0.35)] backdrop-blur-xl backdrop-saturate-150"
      )}
    >
      {/* ===== Top utility bar (chỉ khi đã đăng nhập) ===== */}
      <div className="hidden">
        <div className="mx-auto flex max-w-[92rem] lg:px-8 items-center justify-between px-4 py-1.5 sm:px-6 text-caption text-slate-500">
          <div className="flex items-center gap-5">
            <a href="mailto:support@vitoan.edu.vn" className="flex items-center gap-1.5 hover:text-primary">
              <Mail className="h-3.5 w-3.5" /> support@vitoan.edu.vn
            </a>
          </div>
          {user && (
            <div className="flex items-center gap-4">
              <Link to="/doi-qua" className="flex items-center gap-1.5 hover:text-vietnamese">
                <Gem className="h-3.5 w-3.5 text-vietnamese" /> {user.points ?? 0}
              </Link>
              {user.grade?.name && (
                <span className="flex items-center gap-1.5">
                  <GraduationCap className="h-3.5 w-3.5 text-primary" /> {user.grade.name}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ===== Main nav ===== */}
      <div
        className={cn(
          "mx-auto flex items-center justify-between gap-2 px-3 py-2 sm:gap-5 sm:px-6",
          !user
            ? "max-w-7xl rounded-full border border-white/60 bg-white/60 shadow-[0_8px_30px_-12px_rgba(11,35,64,0.3)] backdrop-blur-xl backdrop-saturate-150"
            : "max-w-[92rem] lg:px-8"
        )}
      >
        <Link to="/" className="group flex shrink-0 items-center gap-2">
          <OwlMascot
            className="h-10 w-10 shrink-0 transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110"
            animated={false}
          />
          <span className="flex flex-col leading-none">
            <span className="font-display text-2xl font-black text-ink">
              Vi<span className="text-primary">Toan</span>
            </span>
            <span className="mt-0.5 hidden text-xs font-extrabold tracking-wide text-secondary min-[1900px]:block">Toán &amp; Tiếng Việt cho bé</span>
          </span>
        </Link>

        {!user ? (
          <nav className="hidden min-w-0 flex-1 items-center justify-center gap-0.5 text-sm xl:flex 2xl:gap-1.5 2xl:text-base">
            <NavLink to="/" end className={({ isActive }) => navItemClass(isActive)}>
              {NAV_LINKS[0].label}
            </NavLink>
            {GUEST_LINKS.map((l) => (
              <a key={l.to} href={assetUrl(l.to)} className={navItemClass(false)}>
                {l.label}
              </a>
            ))}
          </nav>
        ) : (
          <nav className="hidden min-w-0 flex-1 items-center justify-center gap-1 text-base xl:flex 2xl:gap-2">
            <NavLink to="/" end className={({ isActive }) => navItemClass(isActive)}>
              <Home className="hidden h-5 w-5 min-[1500px]:block" /> {NAV_LINKS[0].label}
            </NavLink>
            <GradesDropdown activeGrade={user?.grade} />
            {STUDY_ITEMS.map((item) => (
              <NavLink key={item.to} to={item.to} className={({ isActive }) => navItemClass(isActive)}>
                {({ isActive }) => (
                  <>
                    <item.Icon className={cn("hidden h-5 w-5 shrink-0 min-[1500px]:block", isActive ? "text-white" : item.color)} /> {item.label}
                  </>
                )}
              </NavLink>
            ))}
            <MoreDropdown />
          </nav>
        )}

        <div className="flex items-center gap-2 text-sm sm:gap-3">
          {user ? (
            <>
              {user.role === "Student" && (
                <Link
                  to="/doi-qua"
                  title="Điểm thưởng — bấm để đổi quà"
                  className="hidden items-center gap-1.5 rounded-full bg-white/70 px-3 py-1.5 font-display text-base font-black text-sky-600 transition hover:bg-white sm:flex"
                >
                  <Gem className="h-5 w-5" /> {(user.points ?? 0).toLocaleString("vi-VN")}
                </Link>
              )}
              {user.role === "Student" && (
                <NavLink
                  to={AI_ITEM.to}
                  className={({ isActive }) =>
                    cn("hidden items-center gap-1.5 rounded-full px-3.5 py-1.5 font-black transition min-[1500px]:flex", isActive ? "bg-primary text-white" : "bg-primary/10 text-primary hover:bg-primary/20")
                  }
                >
                  <Bot className="h-5 w-5" /> {AI_ITEM.label}
                </NavLink>
              )}
              {user.role === "Student" && <NotificationBell />}
              <UserMenu user={user} onLogout={handleLogout} />
            </>
          ) : (
            <>
              <Link
                to="/dang-nhap"
                className="hidden whitespace-nowrap rounded-full border border-slate-300 bg-white px-5 py-2 font-bold text-slate-700 transition hover:border-primary hover:text-primary sm:inline"
              >
                Đăng nhập
              </Link>
              <Link
                to="/dang-ky"
                className="whitespace-nowrap rounded-full bg-primary px-4 py-2 font-black text-white shadow-[0_4px_0_0_#1d4ed8] transition hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none sm:px-5"
              >
                <span className="hidden sm:inline">Trải nghiệm ngay</span>
                <span className="sm:hidden">Đăng ký</span>
              </Link>
            </>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={mobileOpen ? "Đóng menu" : "Mở menu"}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-50 xl:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && <MobileMenu user={user} onLogout={handleLogout} onClose={() => setMobileOpen(false)} />}
    </header>
  );
}
