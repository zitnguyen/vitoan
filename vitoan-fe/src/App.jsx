import MissionReward from "./components/common/MissionReward.jsx";
import { reloadIfOutdated } from "./lib/appUpdate.js";
import { lazy, Suspense, useEffect } from "react";
import { Route, Routes, useLocation, useParams, Navigate } from "react-router-dom";
import SiteHeader from "./components/layout/SiteHeader.jsx";
import SiteFooter from "./components/layout/SiteFooter.jsx";
import MobileTabBar from "./components/layout/MobileTabBar.jsx";
import { cn } from "./lib/utils";
import { useAuth } from "./context/AuthContext.jsx";
import ScrollToTop from "./components/common/ScrollToTop.jsx";
import ProtectedRoute from "./components/common/ProtectedRoute.jsx";
import NotFoundPage from "./components/common/NotFoundPage.jsx";

import HomePage from "./modules/home/HomePage.jsx";
import LoginPage from "./modules/auth/LoginPage.jsx";
import RegisterPage from "./modules/auth/RegisterPage.jsx";
const ForgotPasswordPage = lazy(() => import("./modules/auth/ForgotPasswordPage.jsx"));
const SelectGradePage = lazy(() => import("./modules/auth/SelectGradePage.jsx"));
const ChangePasswordPage = lazy(() => import("./modules/auth/ChangePasswordPage.jsx"));
const LessonListPage = lazy(() => import("./modules/learning/LessonListPage.jsx"));
const LessonContentPage = lazy(() => import("./modules/learning/LessonContentPage.jsx"));
const PlayQuizPage = lazy(() => import("./modules/practice/PlayQuizPage.jsx"));
const ResultPage = lazy(() => import("./modules/practice/ResultPage.jsx"));
const OnTapPage = lazy(() => import("./modules/practice/OnTapPage.jsx"));
const ReviewMistakesPage = lazy(() => import("./modules/practice/ReviewMistakesPage.jsx"));
const TestListPage = lazy(() => import("./modules/tests/TestListPage.jsx"));
const TestTakingPage = lazy(() => import("./modules/tests/TestTakingPage.jsx"));
const TestResultPage = lazy(() => import("./modules/tests/TestResultPage.jsx"));
const ArenaPage = lazy(() => import("./modules/arena/ArenaPage.jsx"));
const RunDetailPage = lazy(() => import("./modules/arena/RunDetailPage.jsx"));
const MissionsPage = lazy(() => import("./modules/rewards/MissionsPage.jsx"));
const AchievementsPage = lazy(() => import("./modules/rewards/AchievementsPage.jsx"));
const RewardsPage = lazy(() => import("./modules/rewards/RewardsPage.jsx"));
const LeaderboardPage = lazy(() => import("./modules/rewards/LeaderboardPage.jsx"));
const ProfilePage = lazy(() => import("./modules/profile/ProfilePage.jsx"));
const StatsPage = lazy(() => import("./modules/profile/StatsPage.jsx"));
const HistoryPage = lazy(() => import("./modules/profile/HistoryPage.jsx"));
const AIChatPage = lazy(() => import("./modules/chat/AIChatPage.jsx"));
const NewsPage = lazy(() => import("./modules/news/NewsPage.jsx"));
const NewsDetailPage = lazy(() => import("./modules/news/NewsDetailPage.jsx"));

import AdminShell from "./modules/admin/components/AdminShell.jsx";
import Spinner from "./components/ui/Spinner.jsx";

const AdminDashboardPage = lazy(() => import("./modules/admin/pages/AdminDashboardPage.jsx"));
const AdminCatalogPage = lazy(() => import("./modules/admin/pages/AdminCatalogPage.jsx"));
const AdminLessonsPage = lazy(() => import("./modules/admin/pages/AdminLessonsPage.jsx"));
const AdminQuestionsPage = lazy(() => import("./modules/admin/pages/AdminQuestionsPage.jsx"));
const AdminQuestionBankPage = lazy(() => import("./modules/admin/pages/AdminQuestionBankPage.jsx"));
const AdminPracticeSetsPage = lazy(() => import("./modules/admin/pages/AdminPracticeSetsPage.jsx"));
const AdminReviewContentPage = lazy(() => import("./modules/admin/pages/AdminReviewContentPage.jsx"));
const AdminLessonImagesPage = lazy(() => import("./modules/admin/pages/AdminLessonImagesPage.jsx"));
const AdminTestsPage = lazy(() => import("./modules/admin/pages/AdminTestsPage.jsx"));
const AdminArenaPage = lazy(() => import("./modules/admin/pages/AdminArenaPage.jsx"));
const AdminMissionsPage = lazy(() => import("./modules/admin/pages/AdminMissionsPage.jsx"));
const AdminBadgesPage = lazy(() => import("./modules/admin/pages/AdminBadgesPage.jsx"));
const AdminRewardsPage = lazy(() => import("./modules/admin/pages/AdminRewardsPage.jsx"));
const AdminRedemptionsPage = lazy(() => import("./modules/admin/pages/AdminRedemptionsPage.jsx"));
const AdminAccountsPage = lazy(() => import("./modules/admin/pages/AdminAccountsPage.jsx"));
const AdminCommentsPage = lazy(() => import("./modules/admin/pages/AdminCommentsPage.jsx"));
const AdminChatsPage = lazy(() => import("./modules/admin/pages/AdminChatsPage.jsx"));
const AdminNewsPage = lazy(() => import("./modules/admin/pages/AdminNewsPage.jsx"));
const AdminBroadcastPage = lazy(() => import("./modules/admin/pages/AdminBroadcastPage.jsx"));
const AdminReportPage = lazy(() => import("./modules/admin/pages/AdminReportPage.jsx"));

const STUDENT = ["Student"];
const ANY_USER = ["Student", "Manager", "Admin"];
const STAFF = ["Manager", "Admin"];

const guard = (roles, Page) => (
  <ProtectedRoute allowedRoles={roles}>
    <Page />
  </ProtectedRoute>
);
const adminPage = (Page) => (
  <ProtectedRoute allowedRoles={STAFF}>
    <AdminShell>
      <Suspense fallback={<div className="flex justify-center py-16"><Spinner /></div>}>
        <Page />
      </Suspense>
    </AdminShell>
  </ProtectedRoute>
);
const redirect = (to) => <Navigate to={to} replace />;

function GradeDefaultRedirect() {
  const { gradeSlug } = useParams();
  return redirect(`/lop/${gradeSlug}/toan`);
}

// Mỗi dòng: [đường dẫn, trang]. Nhóm theo module, cùng tên thư mục trong src/modules.
const publicRoutes = [
  ["/", <HomePage />],
  ["/dang-nhap", <LoginPage />],
  ["/dang-ky", <RegisterPage />],
  ["/quen-mat-khau", <ForgotPasswordPage />],
  ["/lop/:gradeSlug", <GradeDefaultRedirect />],
  ["/lop/:gradeSlug/:subjectSlug", <LessonListPage />],
  ["/bai/:lessonId", <LessonContentPage />],
  ["/bai/:lessonId/luyen-tap", <PlayQuizPage />],
  ["/luyen-tap/:practiceSetId", <PlayQuizPage />],
  ["/tin-tuc", <NewsPage />],
  ["/tin-tuc/:id", <NewsDetailPage />],
];

const studentRoutes = [
  ["/chon-lop", guard(STUDENT, SelectGradePage)],
  ["/on-tap", guard(STUDENT, OnTapPage)],
  ["/on-lai-cau-sai", guard(STUDENT, ReviewMistakesPage)],
  ["/kiem-tra", guard(STUDENT, TestListPage)],
  ["/kiem-tra/:testId", guard(STUDENT, TestTakingPage)],
  ["/dau-truong", guard(STUDENT, ArenaPage)],
  ["/dau-truong/van/:slug", guard(STUDENT, RunDetailPage)],
  ["/nhiem-vu", guard(STUDENT, MissionsPage)],
  ["/thanh-tich", guard(STUDENT, AchievementsPage)],
  ["/xep-hang", guard(STUDENT, LeaderboardPage)],
  ["/doi-qua", guard(STUDENT, RewardsPage)],
  ["/thong-ke", guard(STUDENT, StatsPage)],
  ["/lich-su", guard(STUDENT, HistoryPage)],
  ["/ban-dong-hanh", guard(STUDENT, AIChatPage)],
];

// Học sinh, quản lý và admin đều vào được (xem kết quả, hồ sơ, đổi mật khẩu).
const sharedRoutes = [
  ["/ket-qua/:attemptId", guard(ANY_USER, ResultPage)],
  ["/kiem-tra/ket-qua/:attemptId", guard(ANY_USER, TestResultPage)],
  ["/ho-so", guard(ANY_USER, ProfilePage)],
  ["/doi-mat-khau", guard(ANY_USER, ChangePasswordPage)],
];

const adminRoutes = [
  ["/admin", adminPage(AdminDashboardPage)],
  ["/admin/lop-mon", adminPage(AdminCatalogPage)],
  ["/admin/bai-hoc", adminPage(AdminLessonsPage)],
  ["/admin/bai-hoc/:lessonId/cau-hoi", adminPage(AdminQuestionsPage)],
  ["/admin/bai-hoc/:lessonId/luyen-tap", adminPage(AdminPracticeSetsPage)],
  ["/admin/bai-hoc/:lessonId/anh", adminPage(AdminLessonImagesPage)],
  ["/admin/bai-hoc/:lessonId/on-tap", adminPage(AdminReviewContentPage)],
  ["/admin/ngan-hang-cau-hoi", adminPage(AdminQuestionBankPage)],
  ["/admin/kiem-tra", adminPage(AdminTestsPage)],
  ["/admin/dau-truong", adminPage(AdminArenaPage)],
  ["/admin/nhiem-vu", adminPage(AdminMissionsPage)],
  ["/admin/huy-hieu", adminPage(AdminBadgesPage)],
  ["/admin/doi-diem", adminPage(AdminRewardsPage)],
  ["/admin/don-doi-qua", adminPage(AdminRedemptionsPage)],
  ["/admin/tai-khoan", adminPage(AdminAccountsPage)],
  ["/admin/binh-luan", adminPage(AdminCommentsPage)],
  ["/admin/tro-ly-ai", adminPage(AdminChatsPage)],
  ["/admin/tin-tuc", adminPage(AdminNewsPage)],
  ["/admin/thong-bao", adminPage(AdminBroadcastPage)],
  ["/admin/bao-cao", adminPage(AdminReportPage)],
  ["/admin/noi-dung-on-tap", redirect("/admin/bai-hoc")],
  ["/admin/danh-sach-luyen-tap", redirect("/admin/bai-hoc")],
];

const AUTH_PATHS = ["/dang-nhap", "/dang-ky", "/quen-mat-khau", "/chon-lop", "/doi-mat-khau"];

export default function App() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  // Chuyển trang là lúc an toàn để đổi sang bản mới (đang làm bài hay đang đấu thì không chuyển trang).
  useEffect(() => {
    reloadIfOutdated();
  }, [pathname]);
  const isAdminRoute = pathname.startsWith("/admin");
  const isFocusRoute =
    /^\/luyen-tap\//.test(pathname) || /^\/bai\/[^/]+\/luyen-tap/.test(pathname) || /^\/kiem-tra\/(?!ket-qua)[^/]+$/.test(pathname);
  const hideChrome = isAdminRoute || isFocusRoute;
  const isAuthRoute = AUTH_PATHS.includes(pathname.replace(/\/$/, ""));
  // Trang Trợ lý AI vừa khít màn hình: không footer, không cuộn trang.
  const isChatRoute = pathname === "/ban-dong-hanh";
  // Ôn tập: màn lớn vừa khít một màn hình, không footer, không cuộn trang (màn nhỏ vẫn cuộn như thường).
  const isFitRoute = pathname.replace(/\/$/, "") === "/on-tap";

  const showTabs = !!user && !hideChrome && !isAuthRoute;

  return (
    <div className={cn(isChatRoute ? "flex h-dvh flex-col overflow-hidden" : "flex min-h-screen flex-col", isFitRoute && "lg:h-dvh lg:overflow-hidden", showTabs && "pb-16 lg:pb-0")}>
      <ScrollToTop />
      <MissionReward />
      {!hideChrome && <SiteHeader />}
      <main className={isChatRoute ? "min-h-0 flex-1" : isFitRoute ? "min-h-screen flex-1 lg:min-h-0" : "min-h-screen flex-1"}>
        <Suspense fallback={<div className="flex justify-center py-24"><Spinner /></div>}>
        <Routes>
          {[...publicRoutes, ...studentRoutes, ...sharedRoutes, ...adminRoutes].map(([path, element]) => (
            <Route key={path} path={path} element={element} />
          ))}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </Suspense>
      </main>
      {!hideChrome && !isChatRoute && !isAuthRoute && (isFitRoute ? <div className="lg:hidden"><SiteFooter /></div> : <SiteFooter />)}
      {showTabs && <MobileTabBar />}
    </div>
  );
}
