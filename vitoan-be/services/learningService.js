// ============================================================================
// TIẾN ĐỘ HỌC BÀI: bài nào đã học xong, phần trăm từng bài (video 30 – lý thuyết 20 – luyện tập 50).
// ============================================================================
const mongoose = require("mongoose");
const Attempt = require("../models/Attempt");
const LessonProgress = require("../models/LessonProgress");
const PracticeProgress = require("../models/PracticeProgress");
const ReviewContent = require("../models/ReviewContent");
const Question = require("../models/Question");
const Lesson = require("../models/Lesson");
const { badRequest } = require("../utils/httpError");

const PASS_PERCENT = 80; // % đúng tối thiểu để tính là đã làm đạt một bài
const STEP_WEIGHTS = { video: 30, theory: 20, practice: 50 }; // trọng số % hoàn thành bài học
const VIDEO_BUCKET_SECONDS = 10; // video chia thành các đoạn 10 giây để đếm phần đã xem
const VIDEO_DONE_RATIO = 0.9; // xem 90% số đoạn = xong video

function isPassed(score, totalQuestions) {
  return totalQuestions > 0 && (score / totalQuestions) * 100 >= PASS_PERCENT;
}

async function lessonProgressMap(studentId, lessonIds) {
  const match = { student: new mongoose.Types.ObjectId(String(studentId)) };
  if (lessonIds)
    match.lesson = {
      $in: lessonIds.map((id) => new mongoose.Types.ObjectId(String(id))),
    };
  const rows = await Attempt.aggregate([
    { $match: match },
    {
      $group: {
        _id: "$lesson",
        attempts: { $sum: 1 },
        bestPercent: {
          $max: {
            $cond: [
              { $gt: ["$totalQuestions", 0] },
              { $multiply: [{ $divide: ["$score", "$totalQuestions"] }, 100] },
              0,
            ],
          },
        },
      },
    },
  ]);
  const map = new Map(
    rows.map((r) => {
      const bestPercent = Math.round(r.bestPercent);
      return [
        String(r._id),
        {
          bestPercent,
          attempts: r.attempts,
          passed: r.bestPercent >= PASS_PERCENT,
        },
      ];
    }),
  );
  // Bài do admin tick "đã học" cũng được tính là đã học xong.
  const forced = await LessonProgress.find({ ...match, adminCompleted: true })
    .select("lesson")
    .lean();
  for (const f of forced) {
    const key = String(f.lesson);
    const cur = map.get(key);
    map.set(key, {
      bestPercent: cur?.bestPercent ?? 100,
      attempts: cur?.attempts || 0,
      passed: true,
    });
  }
  return map;
}

async function passedLessonIds(studentId) {
  const map = await lessonProgressMap(studentId);
  return [...map.entries()].filter(([, v]) => v.passed).map(([id]) => id);
}

function videoBucketTotal(duration) {
  return duration > 0 ? Math.ceil(duration / VIDEO_BUCKET_SECONDS) : 0;
}

function summarizeLearning({
  hasVideo,
  hasTheory,
  questionCount,
  lp,
  attempt,
  practice,
}) {
  const steps = {};
  if (hasVideo) {
    const duration = lp?.videoDuration || 0;
    const total = videoBucketTotal(duration);
    const buckets = lp?.videoBuckets || [];
    // Dữ liệu cũ (trước khi đếm theo đoạn) thì tạm dùng mốc xa nhất.
    const ratio =
      total && buckets.length
        ? buckets.length / total
        : duration
          ? (lp?.videoSeconds || 0) / duration
          : 0;
    const done = !!lp?.videoDone || !!lp?.adminCompleted;
    steps.video = {
      done,
      percent: done ? 100 : Math.min(99, Math.round(ratio * 100)),
      watchedSeconds: Math.min(duration, buckets.length * VIDEO_BUCKET_SECONDS),
      duration,
      position: lp?.videoPosition || 0,
      buckets,
      bucketSeconds: VIDEO_BUCKET_SECONDS,
    };
  }
  if (hasTheory) {
    const done = !!lp?.theoryDone || !!lp?.adminCompleted;
    steps.theory = { done, percent: done ? 100 : 0 };
  }
  if (questionCount > 0) {
    const passed = !!attempt?.passed;
    const best = attempt?.bestPercent ?? null;
    const answered = practice?.answered || 0;
    const total = practice?.total || questionCount;
    const partial = Math.max(
      best && PASS_PERCENT > 0 ? (best / PASS_PERCENT) * 100 : 0,
      total ? (answered / total) * 100 : 0,
    );
    steps.practice = {
      done: passed,
      percent: passed ? 100 : Math.min(99, Math.round(partial)),
      bestPercent: best,
      answered,
      total,
      inProgress: answered > 0,
      attempts: attempt?.attempts || 0,
    };
  }
  const keys = Object.keys(steps);
  const weightSum = keys.reduce((s, k) => s + STEP_WEIGHTS[k], 0);
  const percent = weightSum
    ? Math.round(
        keys.reduce((s, k) => s + STEP_WEIGHTS[k] * steps[k].percent, 0) /
          weightSum,
      )
    : 0;
  const weights = Object.fromEntries(keys.map((k) => [k, STEP_WEIGHTS[k]]));
  return {
    percent,
    steps,
    weights,
    completed: !!steps.practice?.done,
    passPercent: PASS_PERCENT,
  };
}

async function learningForLessons(studentId, lessonIds) {
  const ids = lessonIds.map((id) => new mongoose.Types.ObjectId(String(id)));
  const [reviews, qCounts, lps, practices, attempts] = await Promise.all([
    ReviewContent.find({ lesson: { $in: ids } })
      .select("lesson videoUrl content examples")
      .lean(),
    Question.aggregate([
      { $match: { lesson: { $in: ids } } },
      { $group: { _id: "$lesson", n: { $sum: 1 } } },
    ]),
    LessonProgress.find({ student: studentId, lesson: { $in: ids } }).lean(),
    PracticeProgress.find({ student: studentId, lesson: { $in: ids } })
      .select("lesson answers questionOrder")
      .lean(),
    lessonProgressMap(studentId, ids),
  ]);
  const rMap = new Map(reviews.map((r) => [String(r.lesson), r]));
  const qMap = new Map(qCounts.map((q) => [String(q._id), q.n]));
  const lpMap = new Map(lps.map((l) => [String(l.lesson), l]));
  const pMap = new Map();
  for (const p of practices) {
    const key = String(p.lesson);
    const cur = { answered: p.answers.length, total: p.questionOrder.length };
    const prev = pMap.get(key);
    if (
      !prev ||
      cur.answered / (cur.total || 1) > prev.answered / (prev.total || 1)
    )
      pMap.set(key, cur);
  }
  const result = new Map();
  for (const id of lessonIds) {
    const key = String(id);
    const r = rMap.get(key);
    result.set(
      key,
      summarizeLearning({
        hasVideo: !!r?.videoUrl,
        hasTheory: !!(r?.content || r?.examples?.length),
        questionCount: qMap.get(key) || 0,
        lp: lpMap.get(key),
        attempt: attempts.get(key),
        practice: pMap.get(key),
      }),
    );
  }
  return result;
}

// ----- Các thao tác của trang học -----

// Tiến độ một bài (thanh 3 bước trên trang bài học).
async function getLearning(studentId, lessonId) {
  if (!lessonId) throw badRequest("Thiếu tham số lesson");
  return (await learningForLessons(studentId, [lessonId])).get(String(lessonId));
}

// Lưu tiến độ xem video / đọc lý thuyết. Video chia đoạn 10 giây, xem đủ 90% số đoạn mới tính xong.
async function saveLearning(studentId, { lesson, videoBuckets, videoPosition, videoDuration, theoryDone }) {
  if (!lesson) throw badRequest("Thiếu tham số lesson");
  const lp = (await LessonProgress.findOne({ student: studentId, lesson })) || new LessonProgress({ student: studentId, lesson });
  if (Number(videoDuration) > 0) lp.videoDuration = Math.round(Number(videoDuration));
  if (videoPosition !== undefined && Number(videoPosition) >= 0) lp.videoPosition = Math.round(Number(videoPosition)); // để lần sau phát tiếp
  // Gộp các đoạn vừa xem với đoạn cũ (Set nên không đếm trùng), bỏ chỉ số không hợp lệ.
  if (Array.isArray(videoBuckets) && videoBuckets.length) {
    const total = videoBucketTotal(lp.videoDuration);
    const merged = new Set(lp.videoBuckets);
    for (const b of videoBuckets) {
      const i = Number(b);
      if (Number.isInteger(i) && i >= 0 && (!total || i < total)) merged.add(i);
    }
    lp.videoBuckets = [...merged].sort((a, b) => a - b);
    if (total && lp.videoBuckets.length / total >= VIDEO_DONE_RATIO) lp.videoDone = true; // đủ 90% → xong video
  }
  if (theoryDone !== undefined) lp.theoryDone = !!theoryDone;
  await lp.save();
  return (await learningForLessons(studentId, [lesson])).get(String(lesson));
}

// Trạng thái từng bài trong một chủ đề: mới / đang học / đã xong.
async function lessonStatus(studentId, chapter) {
  if (!chapter) throw badRequest("Thiếu tham số chapter");
  const lessons = await Lesson.find({ chapter, isPublished: true }).sort({ order: 1, createdAt: 1 });
  const ids = lessons.map((l) => l._id);
  const [progress, learning] = await Promise.all([lessonProgressMap(studentId, ids), learningForLessons(studentId, ids)]);
  return lessons.map((lesson) => {
    const p = progress.get(String(lesson._id));
    const l = learning.get(String(lesson._id));
    return {
      lesson: lesson._id,
      status: p?.passed ? "completed" : p || l?.percent > 0 ? "learning" : "new",
      bestPercent: p?.bestPercent ?? null,
      attempts: p?.attempts || 0,
      learnPercent: l?.percent || 0,
    };
  });
}

module.exports = {
  PASS_PERCENT,
  VIDEO_BUCKET_SECONDS,
  VIDEO_DONE_RATIO,
  videoBucketTotal,
  isPassed,
  lessonProgressMap,
  passedLessonIds,
  summarizeLearning,
  learningForLessons,
  getLearning,
  saveLearning,
  lessonStatus,
};
