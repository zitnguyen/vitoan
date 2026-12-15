import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { gradeService, subjectService, attemptService, missionService, userService, reviewSessionService, badgeService } from "../../api/services";
import { useAuth } from "../../context/AuthContext.jsx";
import { useDialog } from "../../context/DialogContext.jsx";
import { cn } from "../../lib/utils";
import OwlMascot from "../../components/illustrations/OwlMascot.jsx";
import OnboardingModal from "../auth/OnboardingModal.jsx";
import GuestLanding from "./GuestLanding.jsx";
import CheckInCard from "../rewards/CheckInCard.jsx";
import LoadError from "../../components/ui/LoadError.jsx";
import { NAVY, CARD } from "./homeUi.jsx";
import { AdventureMap } from "./AdventureMap.jsx";
import { Hero, ContinueCard, ReviewCard, QuickTiles } from "./HomeCards.jsx";
import { DailyMissions, WeekActivity, ClassRank, BadgeCard } from "./HomeWidgets.jsx";

 

// ---------- Trang ----------
function StudentHome({ user }) {
  const [subjects, setSubjects] = useState([]);
  const [stats, setStats] = useState(null);
  const [missions, setMissions] = useState(null);
  const [claimingId, setClaimingId] = useState(null);
  const dialog = useDialog();
  const { refreshUser } = useAuth();

  // Nút "Nhận thưởng!" ở trang chủ: nhận điểm ngay tại chỗ, không chuyển trang.
  async function claimMission(mission) {
    setClaimingId(mission._id);
    try {
      await missionService.claim(mission._id);
      const [list] = await Promise.all([missionService.list(), refreshUser()]);
      setMissions(list.data);
    } catch (e) {
      dialog.alert({ message: e.apiMessage || "Không thể nhận thưởng lúc này" });
    } finally {
      setClaimingId(null);
    }
  }
  const [rank, setRank] = useState(null);
  const [badges, setBadges] = useState({ earned: 0, total: 0 });
  const [continueItem, setContinueItem] = useState(null);
  const [suggest, setSuggest] = useState(null);
  const [reviewDue, setReviewDue] = useState(0);
  const [loadFail, setLoadFail] = useState(false);

  useEffect(() => {
    subjectService.list().then((r) => setSubjects(r.data)).catch(() => setLoadFail(true));
    reviewSessionService.summary().then((r) => setReviewDue(r.data.due)).catch(() => {});
    attemptService.stats().then((r) => setStats(r.data)).catch(() => { setStats({}); setLoadFail(true); });
    missionService.list().then((r) => setMissions(r.data)).catch(() => { setMissions([]); setLoadFail(true); });
    userService.leaderboard(1).then((r) => setRank(r.data)).catch(() => { setRank([]); setLoadFail(true); });
    Promise.all([badgeService.list(), badgeService.myBadges()])
      .then(([all, mine]) => setBadges({ total: all.data.length, earned: mine.data.length }))
      .catch(() => {});
    attemptService
      .myProgressList()
      .then((r) => {
        const p = r.data[0];
        if (p)
          setContinueItem({
            title: p.lesson.title,
            sub: `Đang làm dở ${p.answered}/${p.total} câu`,
            context: [p.lesson.subject?.name, p.lesson.chapter?.title].filter(Boolean).join(" · "),
            answered: p.answered,
            total: p.total,
            to: p.practiceSet ? `/luyen-tap/${p.practiceSet._id}` : `/bai/${p.lesson._id}/luyen-tap`,
          });
      })
      .catch(() => {});
  }, []);

  const fallbackTo = user.grade?.slug ? `/lop/${user.grade.slug}/toan` : "/chon-lop";

  return (
    <div className="mx-auto max-w-[92rem] lg:px-8 space-y-6 px-4 pb-16 pt-6 sm:px-6">
      {!user.onboarded && <OnboardingModal />}
      <div className="rise" style={{ "--i": 0 }}>
        <Hero user={user} stats={stats} />
      </div>
      {loadFail && <LoadError compact />}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <div className="rise" style={{ "--i": 1 }}>
          <ContinueCard
            item={
              continueItem ||
              (suggest && {
                title: suggest.title,
                sub: `Chủ đề tiếp theo · ${suggest.subject}`,
                context: `Đã học xong ${suggest.completed}/${suggest.total} bài`,
                answered: suggest.completed,
                total: suggest.total,
                to: suggest.to,
              })
            }
            fallbackTo={fallbackTo}
          />
          </div>
          <div className="rise" style={{ "--i": 2 }}>
            <ReviewCard due={reviewDue} />
          </div>
          <div className="rise" style={{ "--i": 3 }}>
            <QuickTiles
              gradeSlug={user.grade?.slug}
              claimable={(missions || []).filter((m) => m.progress >= m.goalValue && !m.claimed).length}
            />
          </div>
          {user.grade && subjects.length > 0 && <AdventureMap user={user} subjects={subjects} onCurrent={(x) => setSuggest((p) => p || x)} />}
          {!user.grade && (
            <Link to="/chon-lop" className={cn(CARD, "block p-6 text-center font-black text-primary")}>
              Chọn lớp của em để bắt đầu học →
            </Link>
          )}
        </div>
        <aside className="rise space-y-6" style={{ "--i": 2 }}>
          <CheckInCard compact onCheckedIn={() => missionService.list().then((r) => setMissions(r.data)).catch(() => {})} />
          <DailyMissions missions={missions} onClaim={claimMission} claimingId={claimingId} />
          <WeekActivity stats={stats} />
          <ClassRank rows={rank} />
          <BadgeCard {...badges} />
        </aside>
      </div>
    </div>
  );
}

// Tài khoản không phải học sinh (admin xem thử): chỉ lời chào + danh sách lớp.
function OtherHome({ user }) {
  const [grades, setGrades] = useState([]);
  useEffect(() => {
    gradeService.list().then((r) => setGrades(r.data)).catch(() => {});
  }, []);
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 pb-16 pt-6 sm:px-6">
      <section className="flex items-center gap-5 rounded-[1.5rem] px-6 py-6" style={{ background: "linear-gradient(120deg,#c9ecff 0%,#e7dcff 55%,#ffe1f0 100%)" }}>
        <OwlMascot className="h-28 w-28" />
        <div>
          <h1 className="font-display text-3xl font-black" style={{ color: NAVY }}>
            Xin chào {user.fullName || user.username}!
          </h1>
          <p className="font-semibold text-slate-600">Chọn lớp để xem nội dung như học sinh.</p>
        </div>
      </section>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {grades.map((g) => (
          <Link key={g._id} to={`/lop/${g.slug}/toan`} className={cn(CARD, "p-5 text-center font-display text-xl font-black transition hover:-translate-y-1")} style={{ color: NAVY }}>
            {g.name}
          </Link>
        ))}
      </div>
    </div>
  );
}

export default function HomePage() {
  const { user } = useAuth();
  const { hash } = useLocation();

  // Bấm menu "/#chon-lop"... thì cuộn tới đúng mục
  useEffect(() => {
    if (!hash) return undefined;
    const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    return () => clearTimeout(t);
  }, [hash]);

  const isStudent = useMemo(() => user?.role === "Student", [user]);
  if (!user) return <GuestLanding />;
  return isStudent ? <StudentHome user={user} /> : <OtherHome user={user} />;
}
