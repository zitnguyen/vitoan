// ============================================================================
// LƯỢT THI (ArenaRun): tạo lượt, trả lời một câu, trợ giúp 50:50, kết thúc lượt.
// ============================================================================
const User = require("../../models/User");
const Question = require("../../models/Question");
const ArenaRun = require("../../models/ArenaRun");
const { gradeAnswer } = require("../../utils/grading");
const { badRequest, notFound, conflict } = require("../../utils/httpError");
const { getArenaConfig } = require("./arenaConfig");
const { pickQuestionIds, startPayload } = require("./questionService");
const {
  currentCombo,
  fillUnanswered,
  scoreRun,
  ratingToPoints,
  ratingOf,
  tierInfo,
} = require("./scoringService");
const { resolveDuel, settleLiveDuel } = require("./duelService");
const { boardFor } = require("./leaderboardService");
const { weekRange, weekStartKey, todayStart } = require("./arenaTime");
const { QUESTION_SECONDS, ANSWER_GRACE_SECONDS } = require("./constants");

// Lớp của học sinh; chưa chọn lớp thì không vào đấu trường được.
function gradeOf(user) {
  if (!user.grade) throw badRequest("Em cần chọn lớp trước");
  return user.grade._id || user.grade;
}

// Tạo một lượt thi "playing" chứa đúng danh sách câu (LƯU vào DB trước khi gửi đề).
function createRun({ student, grade, subject, mode, challenge, questionIds }) {
  return ArenaRun.create({
    // [ĐT] LƯU lượt thi + 10 câu vào DB
    student,
    grade,
    subject,
    mode,
    status: "playing", // [ĐT] lượt đang chơi
    challenge,
    questions: questionIds, // [ĐT] 10 mã câu đã bốc, đúng thứ tự
    totalQuestions: questionIds.length,
  });
}

// Lấy lượt đang chơi của chính học sinh; lượt của người khác hoặc đã xong → 404.
async function getPlayingRun(runId, studentId) {
  const run = await ArenaRun.findOne({ _id: runId, student: studentId }); // [ĐT] chỉ lấy lượt của chính mình
  if (!run || run.status !== "playing")
    throw notFound("Lượt thi này không còn nữa"); // [ĐT] lượt đã xong → 404
  return run;
}

// Nút "Chơi ngay": bốc 10 câu, tạo lượt, trả đề.
async function startSolo(user, subject) {
  const grade = gradeOf(user);
  if (!subject) throw badRequest("Chọn môn để thi đấu");
  const questionIds = await pickQuestionIds(grade, subject);
  const run = await createRun({
    student: user._id,
    grade,
    subject,
    mode: "solo",
    questionIds,
  });
  return startPayload(run);
}

// Trả lời một câu: kiểm tra → chấm → lưu → tính combo.
async function answerQuestion(user, runId, { question, selectedIndex, ms }) {
  const run = await getPlayingRun(runId, user._id);
  const usedMs = Math.max(
    0,
    Math.min(Number(ms) || 0, (QUESTION_SECONDS + ANSWER_GRACE_SECONDS) * 1000),
  ); // [ĐT] ms do trình duyệt gửi, kẹp tối đa 33 giây
  if (!run.questions.some((id) => String(id) === String(question)))
    throw badRequest("Câu hỏi không thuộc lượt thi này");
  if (run.answers.some((a) => String(a.question) === String(question)))
    throw conflict("Câu này đã trả lời rồi"); // [ĐT] chặn trả lời lại (409)

  const q = await Question.findById(question).lean();
  const idx = Number.isInteger(selectedIndex) ? selectedIndex : -1; // [ĐT] selectedIndex: 0..3 = A..D, -1 = không chọn
  const correct = idx >= 0 && gradeAnswer(q, { selectedIndex: idx }); // [ĐT] correct: server tự chấm
  run.answers.push({ question, selectedIndex: idx, correct, ms: usedMs }); // [ĐT] lưu câu trả lời vào lượt thi
  await run.save();

  return {
    correct,
    correctIndex: q.correctIndex,
    explanation: q.explanation || "",
    combo: currentCombo(run.answers),
    score: run.answers.filter((a) => a.correct).length,
    answered: run.answers.length,
  };
}

// Trợ giúp 50:50: server chọn ngẫu nhiên 2 đáp án SAI để ẩn; mỗi lượt dùng 1 lần.
async function useFifty(user, runId, question) {
  const run = await getPlayingRun(runId, user._id);
  if (run.lifelineUsed) throw badRequest("Em đã dùng quyền trợ giúp 50:50 rồi"); // [ĐT] 50:50 mỗi lượt 1 lần
  const notInRun = !run.questions.some((id) => String(id) === String(question));
  const answered = run.answers.some(
    (a) => String(a.question) === String(question),
  );
  if (notInRun || answered) throw badRequest("Không dùng được cho câu này");

  const q = await Question.findById(question).lean();
  const wrong = q.choices.map((_, i) => i).filter((i) => i !== q.correctIndex);
  if (wrong.length < 3) throw badRequest("Câu này quá ít đáp án để dùng 50:50");
  const hide = wrong.sort(() => Math.random() - 0.5).slice(0, 2); // [ĐT] 50:50: ẩn ngẫu nhiên 2 đáp án sai
  run.lifelineUsed = true;
  await run.save();
  return { hide };
}

// Kết thúc lượt (xong câu 10 hoặc bấm Thoát): chấm tổng, phân thắng thua, cộng điểm.
async function finishRun(user, runId) {
  const run = await getPlayingRun(runId, user._id);
  fillUnanswered(run);
  const { score, maxCombo, durationSeconds, breakdown } = scoreRun(
    run.answers,
    run.totalQuestions,
  );
  const mine = { score, seconds: durationSeconds };

  // Thách đấu / đấu trực tuyến: so với bạn kia
  const { bonus: duelBonus, duel, liveSettle } = await resolveDuel(run, mine);

  // Lưu lượt: playing → done
  const gain =
    breakdown.correct +
    breakdown.combo +
    breakdown.speed +
    breakdown.perfect +
    duelBonus;
  const before = await ratingOf(run.student); // tính TRƯỚC khi lưu nên chưa gồm lượt này
  run.status = "done"; // [ĐT] chốt lượt thi: playing → done
  run.score = score;
  run.durationSeconds = durationSeconds;
  run.maxCombo = maxCombo;
  run.rating = gain;
  run.finishedAt = new Date();
  await run.save();
  const after = before + gain;

  if (liveSettle) await settleLiveDuel(liveSettle, run, mine);

  // Điểm thưởng vào ví: chỉ 5 lượt đầu mỗi ngày
  const { dailyPaidRuns } = await getArenaConfig();
  const doneToday = await ArenaRun.countDocuments({
    student: run.student,
    status: "done",
    createdAt: { $gte: todayStart() },
  });
  let pointsEarned = 0;
  if (doneToday <= dailyPaidRuns) {
    // [ĐT] chỉ 5 lượt đầu mỗi ngày được quy ra điểm thưởng
    pointsEarned = ratingToPoints(gain);
    if (pointsEarned > 0)
      await User.updateOne(
        { _id: run.student },
        { $inc: { points: pointsEarned } },
      );
  }

  // Hạng trong tuần + lên bậc
  const { start, end } = weekRange(weekStartKey());
  const weekly = await boardFor({
    grade: run.grade,
    subject: run.subject,
    from: start,
    to: end,
    meId: run.student,
    limit: 3,
  });
  const tierBefore = tierInfo(before);
  const tierAfter = tierInfo(after);

  return {
    score,
    total: run.totalQuestions,
    durationSeconds,
    maxCombo,
    gain,
    breakdown: { ...breakdown, duel: duelBonus },
    pointsEarned,
    paidLeft: Math.max(0, dailyPaidRuns - doneToday),
    rating: after,
    tier: tierAfter,
    tierUp: tierAfter.key !== tierBefore.key ? tierAfter : null,
    weeklyRank: weekly.me?.rank || null,
    duel,
    review: run.answers.map((a) => ({
      question: a.question,
      correct: a.correct,
    })),
  };
}

module.exports = {
  gradeOf,
  createRun,
  getPlayingRun,
  startSolo,
  answerQuestion,
  useFifty,
  finishRun,
};
