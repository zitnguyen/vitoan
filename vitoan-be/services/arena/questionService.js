// ============================================================================
// BỐC CÂU HỎI CHO MỘT LƯỢT ĐẤU: LỌC kho → XÁO → CHỌN 10 câu. Gửi đề không kèm đáp án.
// ============================================================================
const Lesson = require("../../models/Lesson");
const Question = require("../../models/Question");
const { dedupeQuestions } = require("../../utils/dedupe");
const { badRequest } = require("../../utils/httpError");
const { getArenaConfig } = require("./arenaConfig");
const {
  ARENA_SIZE,
  QUESTION_SECONDS,
  CHOICE_TYPES,
  DIFFICULTY_RANK,
} = require("./constants");

// LỌC: kho câu dùng cho đấu trường của một lớp + môn.
async function arenaPool(gradeId, subjectId, cfg) {
  // [ĐT] LỌC kho câu
  cfg = cfg || (await getArenaConfig());
  // 1) Bài cùng lớp, cùng môn, đã xuất bản, không bị admin tắt đấu trường
  const lessons = await Lesson.find({
    grade: gradeId,
    subject: subjectId,
    isPublished: true,
    arenaEnabled: { $ne: false },
  }).select("_id");
  // 2) Chỉ câu trắc nghiệm / đúng sai (câu nghe khi admin bật), bỏ câu admin loại riêng
  const types = cfg.includeListening
    ? CHOICE_TYPES
    : CHOICE_TYPES.filter((t) => t !== "listen_choice");
  const questions = await Question.find({
    lesson: { $in: lessons.map((l) => l._id) },
    type: { $in: types }, // [ĐT] chỉ câu trắc nghiệm / đúng sai
    arenaExcluded: { $ne: true }, // [ĐT] bỏ câu admin loại khỏi đấu trường
  }).lean();
  // 3) Bỏ câu trùng nội dung
  return dedupeQuestions(questions); // [ĐT] bỏ câu trùng nội dung
}

// XÁO: Fisher–Yates, mọi thứ tự có xác suất như nhau. Làm trên bản sao, không sửa mảng gốc.
function shuffle(arr) {
  // [ĐT] XÁO trộn Fisher–Yates
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1)); // [ĐT] j ngẫu nhiên trong [0, i]
    [a[i], a[j]] = [a[j], a[i]]; // [ĐT] đổi chỗ a[i] với a[j]
  }
  return a;
}

// CHỌN:
// Trả về null nếu kho không đủ 10 câu.
async function pickQuestions(gradeId, subjectId, n = ARENA_SIZE) {
  // [ĐT] CHỌN 10 câu cho một lượt
  const cfg = await getArenaConfig();
  const pool = await arenaPool(gradeId, subjectId, cfg);
  if (pool.length < n) return null; // [ĐT] kho dưới 10 câu → không đủ để thi

  const byLevel = { easy: [], medium: [], hard: [] };
  for (const q of shuffle(pool))
    (byLevel[q.difficulty] || byLevel.easy).push(q); // [ĐT] chia 3 nhóm dễ / vừa / khó

  const want = { easy: cfg.mixEasy, medium: cfg.mixMedium, hard: cfg.mixHard };
  const picked = [];
  for (const level of ["easy", "medium", "hard"]) {
    picked.push(...byLevel[level].splice(0, want[level])); // [ĐT] lấy 4 dễ + 4 vừa + 2 khó (cắt khỏi nhóm nên không trùng)
  }

  const rest = shuffle([...byLevel.easy, ...byLevel.medium, ...byLevel.hard]);
  while (picked.length < n && rest.length) picked.push(rest.pop()); // [ĐT] nhóm nào thiếu thì bù cho đủ 10

  return picked
    .slice(0, n)
    .sort(
      (a, b) =>
        (DIFFICULTY_RANK[a.difficulty] ?? 0) -
        (DIFFICULTY_RANK[b.difficulty] ?? 0),
    ); // [ĐT] xếp dễ → khó
}

// Bốc câu, báo lỗi rõ ràng nếu không đủ.
async function pickQuestionIds(gradeId, subjectId) {
  const picked = await pickQuestions(gradeId, subjectId);
  if (!picked) throw badRequest("Môn này chưa đủ câu hỏi để thi đấu");
  return picked.map((q) => q._id);
}

// Đề gửi xuống trình duyệt: chỉ nội dung + lựa chọn, KHÔNG có đáp án.
const publicQuestion = (q) => ({
  // [ĐT] đề gửi xuống KHÔNG có đáp án
  _id: q._id,
  type: q.type,
  text: q.text,
  audioText: q.audioText,
  imageUrl: q.imageUrl,
  choices: q.choices,
  choiceImages: q.choiceImages,
});

// Gói dữ liệu bắt đầu trận: mã lượt, thời gian mỗi câu, 10 câu đúng thứ tự đã lưu.
async function startPayload(run) {
  const qs = await Question.find({ _id: { $in: run.questions } }).lean();
  return {
    runId: run._id,
    total: run.questions.length,
    secondsPerQuestion: QUESTION_SECONDS,
    questions: run.questions.map((id) =>
      publicQuestion(qs.find((q) => String(q._id) === String(id))),
    ),
  };
}

module.exports = {
  arenaPool,
  shuffle,
  pickQuestions,
  pickQuestionIds,
  publicQuestion,
  startPayload,
};
