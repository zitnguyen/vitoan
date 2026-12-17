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
  Gift,
  Newspaper,
  Menu,
  X,
  Bot,
  BarChart3,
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
import { REVIEW_ITEM, TEST_ITEM, PROGRESS_ITEM, ARENA_GROUP, REWARD_GROUP, studyGroup } from "./navConfig.js";

const NAV_LINKS = [{ to: "/", label: "Trang chủ" }, { to: "/#vi-sao", label: "Vì sao chọn ViToan" }];
// Menu của khách trên trang chủ: nhảy tới các khối của trang giới thiệu
const GUEST_LINKS = [
  { to: "/#chon-lop", label: "Chương trình học" },
  { to: "/#vinh-danh", label: "Bảng vàng" },
  { to: "/#lo-trinh", label: "Lộ trình" },
  { to: "/#vi-sao", label: "Vì sao chọn" },
  { to: "/tin-tuc", label: "Tin tức" },
];

const navItemClass = (active) =>
  cn(
    "flex select-none items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-2 font-bold transition duration-150 active:scale-[0.96]",
    active
      ? "bg-primary text-white shadow-[0_6px_14px_-6px_rgba(37,99,235,0.75)]"
      : "text-slate-600 hover:bg-primary/10 hover:text-primary active:bg-primary/20"
  );

// Màu số lớp (giống trang "Chọn lớp")
const GRADE_NUM = ["from-emerald-400 to-green-500", "from-sky-400 to-blue-500", "from-amber-400 to-orange-500", "from-violet-400 to-purple-500", "from-pink-400 to-rose-500"];

// Một mục trên thanh ngang của học sinh: biểu tượng + chữ, mục đang mở tô nền nhạt.
const tabClass = (active) =>
  cn(
    "flex select-none items-center gap-1.5 whitespace-nowrap rounded-2xl px-2.5 py-2 text-[15px] font-extrabold transition active:scale-[0.96] xl:px-3.5 xl:text-base",
    active ? "bg-primary/10 text-primary" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
  );

function TabLink({ item }) {
  const { pathname } = useLocation();
  return (
    <Link to={item.to} aria-current={item.match.test(pathname) ? "page" : undefined} className={tabClass(item.match.test(pathname))}>
      <item.Icon className={cn("hidden h-5 w-5 shrink-0 xl:block", item.color)} /> {item.label}
    </Link>
  );
}

function NavDropdown({ group, align = "left" }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const active = group.match.test(pathname);

  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  useEffect(() => setOpen(false), [pathname]);

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={tabClass(active || open)}>
        <group.Icon className={cn("hidden h-5 w-5 shrink-0 xl:block", group.color)} /> {group.label}
        <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className={cn("absolute top-full z-40 mt-2 w-72 rounded-3xl bg-white p-2 shadow-[0_24px_60px_-20px_rgba(11,35,64,0.45)] ring-1 ring-slate-100", align === "right" ? "right-0" : "left-0")}>
          {group.items.map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => cn("flex items-center gap-3 rounded-2xl px-3 py-2.5 transition", isActive ? "bg-primary/10" : "hover:bg-slate-50")}>
              <item.Icon className={cn("h-8 w-8 shrink-0", item.color)} />
              <span>
                <span className="block font-bold text-slate-800">{item.label}</span>
                <span className="block text-xs font-semibold text-slate-500">{item.hint}</span>
              </span>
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
            <Link to="/tin-tuc" onClick={() => setOpen(false)} className={menuItemClass}>
              <Newspaper className="h-6 w-6" /> Tin tức
            </Link>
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

function MobileMenu({ onClose }) {
  const navigate = useNavigate();
  const [grades, setGrades] = useState([]);

  useEffect(() => {
    gradeService.list().then((res) => setGrades(res.data));
  }, []);

  function go(to) {
    onClose();
    navigate(to);
  }

  return (
    <div className="mt-2 rounded-[1.25rem] bg-white shadow-[0_20px_50px_-20px_rgba(11,35,64,0.4)] xl:hidden">
      <div className="max-h-[calc(100vh-96px)] overflow-y-auto px-4 py-4">
        <button type="button" onClick={() => go("/")} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-base font-bold text-slate-600 hover:bg-primary/10 hover:text-primary">
          <Home className="h-6 w-6" /> Trang chủ
        </button>
        <p className="mt-3 px-3 text-xs font-extrabold uppercase tracking-wider text-slate-400">Vào học</p>
        <div className="mt-2 grid grid-cols-5 gap-2 px-1">
          {grades.map((grade, idx) => (
            <button key={grade._id} type="button" onClick={() => go(`/lop/${grade.slug}/toan`)} className="flex flex-col items-center gap-1 rounded-2xl p-2 transition hover:bg-slate-50 active:scale-[0.96]">
              <span className={`flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br font-display text-xl font-black text-white shadow ${GRADE_NUM[idx % GRADE_NUM.length]}`}>
                {grade.order || idx + 1}
              </span>
              <span className="text-xs font-extrabold text-slate-600">{grade.name}</span>
            </button>
          ))}
        </div>
        <button type="button" onClick={() => go(NAV_LINKS[1].to)} className="mt-2 w-full rounded-xl px-3 py-2.5 text-left text-sm font-bold text-slate-600 hover:bg-primary/10 hover:text-primary">
          {NAV_LINKS[1].label}
        </button>
        <div className="mt-3 flex gap-3 border-t border-slate-100 px-1 pt-3">
          <button type="button" onClick={() => go("/dang-nhap")} className="flex-1 rounded-full py-2.5 text-sm font-extrabold text-slate-700 ring-1 ring-slate-200 hover:text-primary hover:ring-primary/40">
            Đăng nhập
          </button>
          <button type="button" onClick={() => go("/dang-ky")} className="flex-1 rounded-full bg-primary py-2.5 text-sm font-extrabold text-white shadow-[0_4px_0_0_#1d4ed8]">
            Trải nghiệm ngay
          </button>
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
          <span className={cn("flex flex-col leading-none", user && "max-[419px]:hidden lg:max-xl:hidden")}>
            <span className="font-display text-2xl font-black text-ink">
              Vi<span className="text-primary">Toan</span>
            </span>
            <span className={cn("mt-0.5 hidden text-xs font-extrabold tracking-wide text-secondary", !user && "min-[1900px]:block")}>Toán &amp; Tiếng Việt cho bé</span>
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
          <nav aria-label="Menu chính" className="hidden min-w-0 flex-1 items-center justify-center gap-0.5 lg:flex xl:gap-1.5">
            <NavDropdown group={studyGroup(user)} />
            <TabLink item={REVIEW_ITEM} />
            <TabLink item={TEST_ITEM} />
            <TabLink item={PROGRESS_ITEM} />
            <span aria-hidden className="mx-1 h-5 w-px bg-slate-300/80" />
            <NavDropdown group={ARENA_GROUP} />
            <NavDropdown group={REWARD_GROUP} align="right" />
          </nav>
        )}

        <div className="flex items-center gap-2 text-sm sm:gap-3">
          {user ? (
            <>
              {user.role === "Student" && (
                <Link
                  to="/doi-qua"
                  title="Điểm thưởng — bấm để đổi quà"
                  className="flex items-center gap-1 rounded-full bg-white/70 px-2.5 py-1.5 font-display text-sm font-black text-sky-600 transition hover:bg-white sm:gap-1.5 sm:px-3 sm:text-base"
                >
                  <Gem className="h-5 w-5" /> {(user.points ?? 0).toLocaleString("vi-VN")}
                </Link>
              )}
              {user.role === "Student" && (
                <NavLink
                  to="/ban-dong-hanh"
                  title="Trợ lý AI"
                  aria-label="Trợ lý AI"
                  className={({ isActive }) =>
                    cn("flex items-center gap-1.5 rounded-full p-2 font-black transition min-[1440px]:px-3.5 min-[1440px]:py-1.5", isActive ? "bg-primary text-white" : "bg-primary/10 text-primary hover:bg-primary/20")
                  }
                >
                  <Bot className="h-5 w-5" /> <span className="hidden min-[1440px]:inline">Trợ lý AI</span>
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
          {!user && <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={mobileOpen ? "Đóng menu" : "Mở menu"}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-50 xl:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>}
        </div>
      </div>

      {!user && mobileOpen && <MobileMenu onClose={() => setMobileOpen(false)} />}
    </header>
  );
}
