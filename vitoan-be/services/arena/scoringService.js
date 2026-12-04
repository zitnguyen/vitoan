// ============================================================================
// TÍNH ĐIỂM: điểm xếp hạng của một lượt, combo, thắng/thua thách đấu, bậc hạng.
// Phần lớn là hàm thuần (không đọc DB), dễ kiểm tra bằng tay.
// ============================================================================
const mongoose = require("mongoose");
const ArenaRun = require("../../models/ArenaRun");
const {
  QUESTION_SECONDS,
  POINTS_PER_CORRECT,
  COMBO_MIN,
  COMBO_BONUS,
  SPEED_LIMIT_MS,
  SPEED_BONUS,
  PERFECT_BONUS,
  RATING_TO_POINTS,
  DUEL_REWARD,
  TIERS,
} = require("./constants");

// Combo hiện tại = số câu đúng liên tiếp tính tới câu cuối cùng đã trả lời.
function currentCombo(answers) {
  let combo = 0;
  for (const a of answers) combo = a.correct ? combo + 1 : 0; // [ĐT] combo = số câu đúng liên tiếp
  return combo;
}

// Câu chưa trả lời khi kết thúc → thêm vào là sai, tính đủ thời gian.
function fillUnanswered(run) {
  for (const id of run.questions) { // [ĐT] KẾT THÚC: câu chưa trả lời tính là sai
    if (!run.answers.some((a) => String(a.question) === String(id))) {
      run.answers.push({ question: id, selectedIndex: -1, correct: false, ms: QUESTION_SECONDS * 1000 });
    }
  }
}

// Điểm của một lượt: số câu đúng, combo, các khoản thưởng, tổng thời gian.
function scoreRun(answers, totalQuestions) {
  const correctAnswers = answers.filter((a) => a.correct);
  let combo = 0;
  let maxCombo = 0;
  let comboBonus = 0;
  for (const a of answers) {
    combo = a.correct ? combo + 1 : 0;
    maxCombo = Math.max(maxCombo, combo);
    if (a.correct && combo >= COMBO_MIN) comboBonus += COMBO_BONUS; // [ĐT] thưởng combo +5 từ câu đúng liên tiếp thứ 3
  }
  const score = correctAnswers.length;
  const totalMs = answers.reduce((s, a) => s + a.ms, 0);
  const avgCorrectMs = score ? correctAnswers.reduce((s, a) => s + a.ms, 0) / score : Infinity;
  const speedBonus = avgCorrectMs < SPEED_LIMIT_MS ? SPEED_BONUS : 0; // [ĐT] thưởng tốc độ +10
  const perfectBonus = score === totalQuestions ? PERFECT_BONUS : 0; // [ĐT] thưởng đúng hết +20
  return {
    score,
    maxCombo,
    durationSeconds: Math.round(totalMs / 1000),
    breakdown: { correct: score * POINTS_PER_CORRECT, combo: comboBonus, speed: speedBonus, perfect: perfectBonus },
  };
}

// So hai lượt thách đấu: nhiều câu đúng hơn thắng, bằng thì ai nhanh hơn thắng.
function compareDuel(mine, theirs) {
  const draw = mine.score === theirs.score && mine.seconds === theirs.seconds;
  const iWin = mine.score > theirs.score || (mine.score === theirs.score && mine.seconds < theirs.seconds); // [ĐT] thắng: đúng nhiều hơn, bằng thì nhanh hơn
  return { draw, iWin, result: draw ? "draw" : iWin ? "win" : "lose" };
}

// Thưởng thách đấu theo kết quả "win" | "draw" | "lose"; đảo góc nhìn cho người còn lại.
const duelReward = (result) => DUEL_REWARD[result];
const flipResult = (result) => (result === "win" ? "lose" : result === "lose" ? "win" : "draw");

// Điểm thưởng vào ví từ điểm xếp hạng.
const ratingToPoints = (gain) => Math.round(gain / RATING_TO_POINTS); // [ĐT] điểm thưởng = 1/4 điểm hạng

// Tổng điểm xếp hạng của học sinh = cộng rating mọi lượt đã chơi xong.
async function ratingOf(studentId) {
  const rows = await ArenaRun.aggregate([
    {
      $match: {
        student: new mongoose.Types.ObjectId(String(studentId)),
        status: { $ne: "playing" }, // [ĐT] bỏ qua lượt bỏ dở (playing)
      },
    },
    { $group: { _id: null, r: { $sum: { $ifNull: ["$rating", { $multiply: ["$score", POINTS_PER_CORRECT] }] } } } },
  ]);
  return rows[0]?.r || 0;
}

// Bậc hạng: mốc cao nhất đã đạt + còn thiếu bao nhiêu để lên bậc kế.
function tierInfo(rating) {
  let idx = 0;
  TIERS.forEach((t, i) => {
    if (rating >= t.min) idx = i; // [ĐT] bậc hạng = mốc cao nhất đã đạt
  });
  const cur = TIERS[idx];
  const next = TIERS[idx + 1] || null;
  return {
    ...cur,
    next: next ? { name: next.name, emoji: next.emoji, need: next.min - rating, min: next.min } : null,
    progress: next ? Math.round(((rating - cur.min) / (next.min - cur.min)) * 100) : 100,
  };
}

module.exports = {
  currentCombo,
  fillUnanswered,
  scoreRun,
  compareDuel,
  duelReward,
  flipResult,
  ratingToPoints,
  ratingOf,
  tierInfo,
};
