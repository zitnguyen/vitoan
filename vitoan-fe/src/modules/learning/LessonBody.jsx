import { Link } from "react-router-dom";
import { Eye, ThumbsUp, BookOpen, Lightbulb, CheckCircle2, RotateCcw, Clock, Rocket, ChevronRight, MessageCircleHeart, Send } from "../../components/ui/icons.jsx";
import OwlMascot from "../../components/illustrations/OwlMascot.jsx";
import { cn } from "../../lib/utils";
import UserAvatar from "../../components/common/UserAvatar.jsx";
import UserName from "../../components/common/UserName.jsx";
import LearningProgress from "./LearningProgress.jsx";
import LoadError from "../../components/ui/LoadError.jsx";
import { LEVEL_LABEL, LEVEL_COLOR, timeAgo } from "./lessonContentShared.js";

export default function LessonBody({ commentText, commentTotal, comments, firstPracticeTarget, handleSubmitComment, handleToggleCommentLike, handleToggleLessonLike, isStudent, learning, legacyQuestionCount, lesson, lessonId, liveLearning, locked, partFail, postingComment, practiceSets, review, saveLearning, scrollTo, setCommentText, theoryDone, theoryRef, user, videoRef, videoSrc }) {
  return (
    <div className="page pt-4">
        <div className="min-w-0">
          {/* ----- Video: hiện ngay đầu trang ----- */}
          <div id="video" className="mx-auto overflow-hidden rounded-3xl bg-slate-900 shadow-elevation-2" style={{ maxWidth: "calc((100vh - 13rem) * 16 / 9)" }}>
            <div className="relative aspect-video w-full">
              {review?.videoUrl && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center text-slate-300">
                  <OwlMascot className="h-14 w-14" animated={false} />
                  <p className="text-sm font-semibold">Đang tải video… nếu quá lâu, hãy kiểm tra kết nối mạng.</p>
                  <a href={review.videoUrl} target="_blank" rel="noreferrer" className="text-sm font-bold text-sky-300 underline">
                    Mở video trên YouTube
                  </a>
                </div>
              )}
              {review?.videoUrl && !videoSrc ? (
                <div className="relative h-full w-full animate-pulse bg-slate-800/60" />
              ) : review?.videoUrl ? (
                <iframe
                  key={videoSrc}
                  ref={videoRef}
                  src={videoSrc}
                  title={review.title}
                  className="relative h-full w-full"
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-primary/10 text-center">
                  <OwlMascot className="h-16 w-16" animated={false} />
                  <p className="text-caption font-semibold text-slate-400">{locked ? "Vui lòng đăng nhập để xem lý thuyết bài này" : "Bài học này chưa có video minh hoạ"}</p>
                </div>
              )}
            </div>
          </div>

          {/* ----- Tên bài + hành động ----- */}
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-3xl bg-white p-4 shadow-elevation-1">
            <div className="min-w-0 flex-1 basis-full sm:basis-0">
              <h1 className="font-display text-h2 leading-tight text-slate-800">{lesson?.title}</h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-slate-500">
                <span className="flex items-center gap-1">
                  <Eye className="h-4 w-4" /> {(lesson?.viewCount || 0).toLocaleString("vi-VN")}
                </span>
                <button
                  type="button"
                  onClick={handleToggleLessonLike}
                  className={cn("flex items-center gap-1 font-semibold", lesson?.likedByMe ? "text-primary" : "hover:text-primary")}
                >
                  <ThumbsUp className={cn("h-4 w-4", lesson?.likedByMe && "fill-primary")} /> {(lesson?.likeCount || 0).toLocaleString("vi-VN")}
                </button>
              </div>
            </div>
            {firstPracticeTarget && (
              <Link
                to={firstPracticeTarget}
                className="flex items-center gap-1.5 rounded-full bg-primary px-6 py-3 text-body font-bold text-white shadow-elevation-2 transition hover:-translate-y-0.5 hover:bg-primary-dark"
              >
                Luyện tập ngay <ChevronRight className="h-5 w-5" />
              </Link>
            )}
          </div>

          {/* ----- Em đã học được bao nhiêu ----- */}
          {isStudent ? (
            learning && (
              <div className="mt-3">
                <LearningProgress
                  learning={liveLearning}
                  practiceTo={firstPracticeTarget}
                  onGoVideo={() => document.getElementById("video")?.scrollIntoView({ behavior: "smooth", block: "start" })}
                  onGoTheory={() => scrollTo(theoryRef)}
                />
              </div>
            )
          ) : (
            !user && (
              <p className="mt-3 rounded-2xl bg-secondary/5 p-4 text-slate-600 ring-1 ring-secondary/20">
                <Link to="/dang-nhap" className="font-bold text-secondary hover:underline">
                  Đăng nhập
                </Link>{" "}
                để lưu tiến độ học: đã xem video tới đâu, đã làm bao nhiêu câu.
              </p>
            )
          )}

          {/* ----- Kiến thức cần nhớ ----- */}
          {(review?.content || review?.examples?.length > 0) && (
            <div ref={theoryRef} className="mt-3 overflow-hidden rounded-3xl bg-white shadow-elevation-1">
              <div className="flex items-center gap-2 bg-primary/5 px-5 py-2.5">
                <BookOpen className="h-5 w-5 text-primary" />
                <span className="text-body font-bold uppercase tracking-wider text-primary">Kiến thức cần nhớ</span>
              </div>
              <div className="p-5">
                {review?.imageUrl && !review.imageUrl.startsWith("data:") && (
                  <img src={review.imageUrl} alt="" className="mb-3 max-h-56 rounded-xl object-contain" />
                )}
                {review?.content && (
                  <ul className="space-y-1.5">
                    {review.content
                      .split("\n")
                      .filter((line) => line.trim())
                      .map((line, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-body-lg leading-relaxed text-slate-700">
                          <span className="mt-2.5 h-2 w-2 shrink-0 rounded-full bg-primary" /> {line.replace(/^[-•]\s*/, "")}
                        </li>
                      ))}
                  </ul>
                )}
                {review?.examples?.length > 0 && (
                  <div className={cn(review?.content && "mt-4")}>
                    <div className="flex items-center gap-1.5 text-secondary">
                      <Lightbulb className="h-4 w-4 fill-amber-300 text-amber-500" />
                      <span className="text-body font-semibold uppercase tracking-wider">Ví dụ</span>
                    </div>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {review.examples.map((example, idx) => (
                        <div key={idx} className="flex items-start gap-2 rounded-xl bg-secondary/5 px-3.5 py-2.5 text-body-lg text-slate-700">
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary/15 text-caption font-bold text-secondary">
                            {idx + 1}
                          </span>
                          {example}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {isStudent && (
                  <div className="mt-4 flex justify-end border-t border-slate-100 pt-4">
                    {theoryDone ? (
                      <span className="flex items-center gap-1.5 rounded-full bg-green-50 px-4 py-2 font-bold text-green-700">
                        <CheckCircle2 className="h-5 w-5" /> Em đã đọc xong phần này
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => saveLearning({ theoryDone: true })}
                        className="flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 font-bold text-white shadow-elevation-1 hover:bg-primary-dark"
                      >
                        <CheckCircle2 className="h-5 w-5" /> Em đã đọc xong
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {partFail && <div className="mt-5"><LoadError compact /></div>}

          {/* ----- Bài luyện tập ----- */}
          <div className="mt-5">
            <h2 className="section-title">
              <Rocket className="h-5 w-5 text-vietnamese" /> Bài luyện tập
            </h2>
            {practiceSets.length > 0 ? (
              <div className="mt-2 space-y-2">
                {practiceSets.map((set) => {
                  const completed = !!set.lastAttempt;
                  return (
                    <Link
                      key={set._id}
                      to={`/luyen-tap/${set._id}`}
                      className="group flex items-center gap-3 rounded-2xl bg-white p-4 shadow-elevation-1 transition hover:ring-primary/30"
                    >
                      <span
                        className={cn(
                          "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white",
                          completed ? "bg-primary" : "bg-vietnamese"
                        )}
                      >
                        {completed ? <CheckCircle2 className="h-5 w-5" /> : <Rocket className="h-5 w-5" />}
                      </span>
                      <div className="flex-1">
                        <p className="font-display text-body-lg font-bold text-slate-800">{set.title}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-slate-500">
                          <span className={cn("rounded-full px-2 py-0.5 font-semibold", LEVEL_COLOR[set.level])}>{LEVEL_LABEL[set.level]}</span>
                          <span>{set.questionCount} câu</span>
                          {set.timeLimitSeconds > 0 && (
                            <span className="flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" /> {Math.round(set.timeLimitSeconds / 60)} phút
                            </span>
                          )}
                          {completed && (
                            <span className="font-semibold text-primary">
                              Gần nhất: {set.lastAttempt.score}/{set.lastAttempt.totalQuestions}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-xl px-4 py-2 text-sm font-bold",
                          completed ? "border border-slate-200 text-slate-600" : "bg-primary text-white group-hover:bg-primary-dark"
                        )}
                      >
                        {completed ? (
                          <span className="flex items-center gap-1">
                            <RotateCcw className="h-3.5 w-3.5" /> Làm lại
                          </span>
                        ) : (
                          "Bắt đầu"
                        )}
                      </span>
                    </Link>
                  );
                })}
              </div>
            ) : legacyQuestionCount > 0 ? (
              <Link
                to={`/bai/${lessonId}/luyen-tap`}
                className="group mt-2 flex items-center gap-3 rounded-2xl bg-white p-4 shadow-elevation-1 transition hover:ring-primary/30"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-vietnamese text-white">
                  <Rocket className="h-5 w-5" />
                </span>
                <div className="flex-1">
                  <p className="font-display font-bold text-slate-800">Luyện tập {lesson?.title}</p>
                  <p className="text-sm text-slate-500">{legacyQuestionCount} câu hỏi · làm xong câu nào biết đúng sai ngay</p>
                </div>
                <span className="shrink-0 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white group-hover:bg-primary-dark">Bắt đầu</span>
              </Link>
            ) : (
              <p className="mt-2 rounded-2xl bg-white p-4 text-body text-slate-500 shadow-elevation-1">
                {locked ? "Vui lòng đăng nhập để xem bài luyện tập" : "Bài học này chưa có bài luyện tập."}
              </p>
            )}
          </div>

          {/* ----- Bình luận ----- */}
          <div className="mt-6">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="section-title">
                <MessageCircleHeart className="h-5 w-5 text-violet-500" /> Bình luận
              </h2>
              <span className="text-caption font-semibold text-slate-400">{commentTotal} bình luận</span>
            </div>

            {user ? (
              <form onSubmit={handleSubmitComment} className="mt-2 flex items-start gap-3 rounded-2xl bg-white p-3 shadow-elevation-1">
                <UserAvatar user={user} size="h-11 w-11" decoSize="text-xs" />
                <div className="flex-1">
                  <textarea
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Em thấy bài học này thế nào?"
                    rows={2}
                    maxLength={1000}
                    className="w-full resize-none rounded-xl border border-slate-200 px-3.5 py-2 text-body text-slate-700 outline-none focus:border-primary/50"
                  />
                  <div className="mt-1.5 flex justify-end">
                    <button
                      type="submit"
                      disabled={!commentText.trim() || postingComment}
                      className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-sm font-bold text-white transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" /> Gửi
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <p className="mt-2 rounded-2xl bg-white p-3 text-body text-slate-500 shadow-elevation-1">
                <Link to="/dang-nhap" className="font-semibold text-primary hover:underline">
                  Đăng nhập
                </Link>{" "}
                để bình luận bài học này.
              </p>
            )}

            <div className="mt-3 space-y-2.5">
              {comments.map((c) => (
                <div key={c._id} className="flex items-start gap-3">
                  <UserAvatar user={c.user} size="h-11 w-11" decoSize="text-xs" />
                  <div className="flex-1 rounded-2xl bg-white p-3 shadow-elevation-1">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <UserName user={c.user} name={c.user?.fullName || "Học sinh ViToan"} />
                      <p className="text-caption text-slate-400">{c.user?.grade?.name ? `Học sinh ${c.user.grade.name}` : "Học sinh ViToan"}</p>
                    </div>
                    <p className="mt-0.5 text-body text-slate-700">{c.text}</p>
                    <div className="mt-1.5 flex items-center gap-4 text-caption text-slate-400">
                      <span>{timeAgo(c.createdAt)}</span>
                      <button type="button" onClick={() => handleToggleCommentLike(c._id)} className="flex items-center gap-1 font-semibold hover:text-primary">
                        <ThumbsUp className="h-3.5 w-3.5" /> {c.likes?.length || 0}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
              {comments.length === 0 && (
                <p className="rounded-2xl bg-white p-3 text-body text-slate-400 shadow-elevation-1">
                  Chưa có bình luận nào. Hãy là người đầu tiên chia sẻ cảm nhận!
                </p>
              )}
            </div>
          </div>
        </div>
    </div>
  );
}
