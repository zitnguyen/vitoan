import { setLastSubject } from "../../lib/lastSubject.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Lock, ChevronLeft } from "../../components/ui/icons.jsx";
import { lessonService, questionService, reviewContentService, practiceSetService, commentService, chapterService, attemptService } from "../../api/services";
import { useAuth } from "../../context/AuthContext.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import IdBadge from "../../components/common/IdBadge.jsx";
import { cn } from "../../lib/utils";
import { trackYouTube, withJsApi, withStart } from "../../lib/youtube.js";
import LessonBody from "./LessonBody.jsx";

export default function LessonContentPage() {
  const { lessonId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isStudent = user?.role === "Student";
  const [lesson, setLesson] = useState(null);
  const [review, setReview] = useState(null);
  const [practiceSets, setPracticeSets] = useState([]);
  const [legacyQuestionCount, setLegacyQuestionCount] = useState(0);
  const [chapter, setChapter] = useState(null);
  const [learning, setLearning] = useState(null);
  const videoRef = useRef(null);
  const theoryRef = useRef(null);
  const [comments, setComments] = useState([]);
  const [commentTotal, setCommentTotal] = useState(0);
  const [commentText, setCommentText] = useState("");
  const [postingComment, setPostingComment] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [partFail, setPartFail] = useState(false);

  const lessonSubjectSlug = lesson?.subject?.slug;
  useEffect(() => setLastSubject(lessonSubjectSlug), [lessonSubjectSlug]);
  useEffect(() => {
    setLoading(true);
    setLoadError("");
    setPartFail(false);
    const soft = (empty) => (err) => {
      if (err.response?.status !== 401) setPartFail(true);
      return empty;
    };
    Promise.all([
      lessonService.getOne(lessonId, { trackView: 1 }),
      reviewContentService.getByLesson(lessonId).catch(soft({ data: null })),
      practiceSetService.listByLesson(lessonId).catch(soft({ data: [] })),
      questionService.listByLesson(lessonId).catch(soft({ data: [] })),
      commentService.listByLesson(lessonId).catch(soft({ data: [], total: 0 })),
    ])
      .then(([lessonRes, reviewRes, setsRes, questionsRes, commentsRes]) => {
        setLesson(lessonRes.data);
        setReview(reviewRes.data);
        setPracticeSets(setsRes.data);
        setLegacyQuestionCount(questionsRes.data.length);
        setComments(commentsRes.data);
        setCommentTotal(commentsRes.total || commentsRes.data.length);
        setLoading(false);
      })
      .catch((err) => {
        setLoadError(err.apiMessage || "Không thể tải bài học");
        setLoading(false);
      });
  }, [lessonId]);

  // Tên chủ đề cho thanh đường dẫn.
  const chapterId = lesson?.chapter;
  useEffect(() => {
    if (!chapterId || !lesson) return;
    chapterService
      .list({ subject: lesson.subject?._id, grade: lesson.grade?._id })
      .then((res) => setChapter(res.data.find((c) => c._id === chapterId) || null))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterId]);

  const watchedRef = useRef(new Set());
  const [liveVideo, setLiveVideo] = useState(null);
  // Giây phát tiếp video — chốt 1 lần khi mở bài (null = chưa tải xong tiến độ).
  const [resumeAt, setResumeAt] = useState(null);

  function applyLearning(data) {
    const v = data?.steps?.video;
    if (v) {
      v.buckets?.forEach((b) => watchedRef.current.add(b));
      setLiveVideo((prev) => ({
        position: prev?.position ?? v.position,
        duration: v.duration || prev?.duration || 0,
        count: watchedRef.current.size,
      }));
    }
    setLearning(data);
  }

  const localPosKey = `vitoan_video_pos:${lessonId}`;
  function readLocalPos() {
    try {
      return JSON.parse(localStorage.getItem(localPosKey) || "null");
    } catch {
      return null;
    }
  }
  function writeLocalPos(position, duration) {
    try {
      localStorage.setItem(localPosKey, JSON.stringify({ position, duration, at: Date.now() }));
    } catch {
      // bộ nhớ trình duyệt bị chặn — vẫn còn bản lưu trên server
    }
  }

  useEffect(() => {
    setLearning(null);
    setLiveVideo(null);
    setResumeAt(null);
    watchedRef.current = new Set();
    if (!isStudent) return;
    attemptService
      .getLearning(lessonId)
      .then((res) => {
        const v = res.data?.steps?.video;
        const local = readLocalPos();
        const pos = local?.position > 0 ? local.position : v?.position || 0;
        // Đã xem hết (hoặc gần hết) thì mở lại từ đầu.
        const dur = v?.duration || local?.duration || 0;
        setResumeAt(pos >= 3 && (!dur || pos < dur - 10) ? pos : 0);
        applyLearning(res.data);
      })
      .catch(() => setResumeAt(readLocalPos()?.position || 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, isStudent]);

  const saveLearning = useCallback(
    (patch) => {
      if (!isStudent) return;
      attemptService
        .saveLearning({ lesson: lessonId, ...patch })
        .then((res) => applyLearning(res.data))
        .catch(() => {});
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isStudent, lessonId]
  );

  const videoSrc = isStudent
    ? resumeAt === null
      ? null
      : withStart(withJsApi(review?.videoUrl), resumeAt)
    : withJsApi(review?.videoUrl);
  const learningReady = !!learning;
  useEffect(() => {
    if (!isStudent || !videoSrc || !videoRef.current || !learningReady) return undefined;
    const v = learning?.steps?.video;
    return trackYouTube(videoRef.current, {
      bucketSeconds: v?.bucketSeconds || 10,
      startAt: resumeAt || 0,
      onTick: ({ position, duration, bucket }) => {
        if (bucket !== null && bucket !== undefined) watchedRef.current.add(bucket);
        setLiveVideo({ position, duration, count: watchedRef.current.size });
        if (position > 0) writeLocalPos(position, duration);
      },
      onFlush: ({ buckets, position, duration, final }) => {
        if (!buckets.length && !position) return;
        const patch = { videoBuckets: buckets, videoPosition: position, videoDuration: duration };
        if (final) attemptService.saveLearningKeepalive({ lesson: lessonId, ...patch });
        else saveLearning(patch);
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStudent, videoSrc, learningReady, saveLearning]);

  const liveLearning = (() => {
    if (!learning?.steps?.video || !liveVideo) return learning;
    const v = learning.steps.video;
    const bucketSeconds = v.bucketSeconds || 10;
    const duration = liveVideo.duration || v.duration;
    const total = duration ? Math.ceil(duration / bucketSeconds) : 0;
    const ratio = total ? liveVideo.count / total : v.percent / 100;
    const done = v.done || ratio >= 0.9;
    const video = {
      ...v,
      done,
      duration,
      position: liveVideo.position,
      watchedSeconds: Math.min(duration, liveVideo.count * bucketSeconds),
      percent: done ? 100 : Math.min(99, Math.round(ratio * 100)),
    };
    const steps = { ...learning.steps, video };
    const weights = learning.weights || {};
    const keys = Object.keys(steps);
    const wSum = keys.reduce((s, k) => s + (weights[k] || 0), 0);
    const percent = wSum ? Math.round(keys.reduce((s, k) => s + (weights[k] || 0) * steps[k].percent, 0) / wSum) : learning.percent;
    return { ...learning, steps, percent };
  })();

  function scrollTo(ref) {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function handleToggleLessonLike() {
    if (!user) {
      navigate("/dang-nhap");
      return;
    }
    try {
      const res = await lessonService.toggleLike(lessonId);
      setLesson((prev) => ({ ...prev, likeCount: res.data.likeCount, likedByMe: res.data.likedByMe }));
    } catch {
      // ignore transient like errors
    }
  }

  async function handleSubmitComment(e) {
    e.preventDefault();
    if (!user || !commentText.trim() || postingComment) return;
    setPostingComment(true);
    try {
      const res = await commentService.create({ lesson: lessonId, text: commentText.trim() });
      setComments((prev) => [res.data, ...prev]);
      setCommentTotal((prev) => prev + 1);
      setCommentText("");
    } catch {
      // ignore transient comment errors
    } finally {
      setPostingComment(false);
    }
  }

  async function handleToggleCommentLike(commentId) {
    if (!user) {
      navigate("/dang-nhap");
      return;
    }
    try {
      const res = await commentService.toggleLike(commentId);
      setComments((prev) => prev.map((c) => (c._id === commentId ? { ...c, likes: Array(res.data.likeCount).fill(user._id) } : c)));
    } catch {
      // ignore transient like errors
    }
  }

  if (loading && !lesson) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Spinner />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-4 py-10 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <Lock className="h-7 w-7" />
        </span>
        <p className="mt-4 text-body-lg font-semibold text-slate-800">{loadError}</p>
        {user ? (
          <>
            <p className="mt-1 text-caption text-slate-500">Bài học có thể đã bị xoá hoặc không thuộc lớp của em.</p>
            <div className="mt-5"><Link to="/" className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark">Về trang chủ</Link></div>
          </>
        ) : (
          <>
          <p className="mt-1 text-caption text-slate-500">Đăng nhập hoặc đăng ký để tiếp tục học bài này.</p>
        <div className="mt-5 flex gap-3">
          <Link to="/dang-nhap" className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:border-primary/40 hover:text-primary">
            Đăng nhập
          </Link>
          <Link to="/dang-ky" className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark">
            Đăng ký miễn phí
          </Link>
        </div>
          </>
        )}
      </div>
    );
  }

  const firstPracticeTarget = practiceSets[0]
    ? `/luyen-tap/${practiceSets[0]._id}`
    : legacyQuestionCount > 0
    ? `/bai/${lessonId}/luyen-tap`
    : null;

  const gradeSlug = lesson?.grade?.slug;
  const subjectSlug = lesson?.subject?.slug;
  // Lùi 1 cấp: về đúng chủ đề chứa bài học này trên trang danh sách.
  const backTo =
    gradeSlug && subjectSlug ? `/lop/${gradeSlug}/${subjectSlug}${chapterId ? `?chu-de=${chapterId}` : ""}` : "/";
  const theoryDone = !!learning?.steps?.theory?.done;
  // Bài không học thử: khách nhận 401 ở lý thuyết và luyện tập, phải nói rõ thay vì báo "chưa có".
  const locked = !user && !lesson?.isTrial;

  return (
    <div className={cn("transition-opacity", loading && "opacity-60")}>
      {/* ===== Thanh lùi 1 cấp + vị trí hiện tại ===== */}
      <div className="border-b border-slate-100 bg-white">
        <div className="mx-auto flex max-w-[92rem] lg:px-8 items-center gap-3 px-4 py-2 sm:px-6">
          <Link
            to={backTo}
            className="flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1.5 text-sm font-bold text-slate-600 hover:bg-primary/10 hover:text-primary"
          >
            <ChevronLeft className="h-4 w-4" /> Chủ đề
          </Link>
          <p className="min-w-0 flex-1 break-words text-sm text-slate-500">
            {lesson?.subject?.name} · {lesson?.grade?.name}
            {chapter?.title && <span className="font-semibold text-slate-700"> · {chapter.title}</span>}
          </p>
          <IdBadge id={lessonId} label="Bài" />
        </div>
      </div>

      <LessonBody commentText={commentText} commentTotal={commentTotal} comments={comments} firstPracticeTarget={firstPracticeTarget} handleSubmitComment={handleSubmitComment} handleToggleCommentLike={handleToggleCommentLike} handleToggleLessonLike={handleToggleLessonLike} isStudent={isStudent} learning={learning} legacyQuestionCount={legacyQuestionCount} lesson={lesson} lessonId={lessonId} liveLearning={liveLearning} locked={locked} partFail={partFail} postingComment={postingComment} practiceSets={practiceSets} review={review} saveLearning={saveLearning} scrollTo={scrollTo} setCommentText={setCommentText} theoryDone={theoryDone} theoryRef={theoryRef} user={user} videoRef={videoRef} videoSrc={videoSrc} />
    </div>
  );
}
