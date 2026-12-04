// ============================================================================
// HẰNG SỐ ĐẤU TRƯỜNG – mọi con số cố định đều khai báo ở đây.
// (Các số admin chỉnh được trên trang quản trị nằm ở arenaConfig.js → DEFAULTS.)
// ============================================================================

// ----- Đề thi -----
const ARENA_SIZE = 10; // [ĐT] mỗi lượt 10 câu
const QUESTION_SECONDS = 30; // [ĐT] 30 giây mỗi câu
const ANSWER_GRACE_SECONDS = 3; // cho trễ thêm 3 giây vì mạng chậm khi nhận thời gian trả lời
const CHOICE_TYPES = ["multiple_choice", "true_false", "listen_choice"]; // loại câu được dùng (câu nghe chỉ khi admin bật)
const DIFFICULTY_RANK = { easy: 0, medium: 1, hard: 2 }; // thứ tự xếp đề: dễ → vừa → khó

// ----- Điểm xếp hạng (rating) của một lượt -----
const POINTS_PER_CORRECT = 10; // mỗi câu đúng 10 điểm
const COMBO_MIN = 3; // từ câu đúng liên tiếp thứ 3 trở đi…
const COMBO_BONUS = 5; // …mỗi câu thêm 5 điểm
const SPEED_LIMIT_MS = 8000; // trung bình câu đúng dưới 8 giây…
const SPEED_BONUS = 10; // …thêm 10 điểm
const PERFECT_BONUS = 20; // đúng cả 10 câu thêm 20 điểm
const RATING_TO_POINTS = 4; // điểm thưởng vào ví = điểm xếp hạng / 4

// ----- Thách đấu -----
const DUEL_REWARD = { win: 30, draw: 10, lose: 5 }; // [ĐT] thưởng thách đấu: thắng 30, hoà 10, thua 5
const CREATOR_PLAY_MINUTES = 60; // người thách có 60 phút để chơi xong lượt của mình

// ----- Đấu trực tiếp -----
const LIVE_WAIT_SECONDS = 120; // [ĐT] phòng chờ đối thủ tối đa 2 phút
const LIVE_PLAY_MINUTES = 30; // đã ghép được thì có 30 phút để đấu
const LIVE_IDLE_FORFEIT_MS = 2 * 60 * 1000; // đối thủ không hoạt động quá 2 phút → xử thua
const LIVE_STALE_GRACE_MS = 10 * 60 * 1000; // phòng chờ hết hạn quá 10 phút thì xoá

// ----- Bậc hạng (theo tổng điểm xếp hạng, các mốc phải tăng dần) -----
const TIERS = [
  { key: "dong", name: "Đồng", min: 0, emoji: "🥉" },
  { key: "bac", name: "Bạc", min: 150, emoji: "🥈" },
  { key: "vang", name: "Vàng", min: 400, emoji: "🥇" },
  { key: "bachkim", name: "Bạch kim", min: 800, emoji: "💠" },
  { key: "kimcuong", name: "Kim cương", min: 1500, emoji: "💎" },
];

// ----- Tác vụ định kỳ & giới hạn danh sách -----
const JOB_EVERY_MS = 5 * 60 * 1000; // 5 phút chạy dọn thách đấu + chốt giải tuần một lần
const SWEEP_MIN_GAP_MS = 30 * 1000; // không dọn lại nếu vừa dọn trong 30 giây
const CLASSMATES_LIMIT = 60; // số bạn cùng lớp tối đa hiện khi chọn bạn thách đấu
const INCOMING_LIMIT = 10; // số lời thách đang chờ hiện ở sảnh
const MY_CHALLENGES_LIMIT = 8; // số trận thách đấu gần đây của em
const ARENA_NOTES_LIMIT = 12; // số thông báo đấu trường hiện ở sảnh
const ARENA_NOTE_TYPES = ["challenge", "challenge-result", "challenge-closed", "weekly-prize", "arena-live"];

module.exports = {
  ARENA_SIZE,
  QUESTION_SECONDS,
  ANSWER_GRACE_SECONDS,
  CHOICE_TYPES,
  DIFFICULTY_RANK,
  POINTS_PER_CORRECT,
  COMBO_MIN,
  COMBO_BONUS,
  SPEED_LIMIT_MS,
  SPEED_BONUS,
  PERFECT_BONUS,
  RATING_TO_POINTS,
  DUEL_REWARD,
  CREATOR_PLAY_MINUTES,
  LIVE_WAIT_SECONDS,
  LIVE_PLAY_MINUTES,
  LIVE_IDLE_FORFEIT_MS,
  LIVE_STALE_GRACE_MS,
  TIERS,
  JOB_EVERY_MS,
  SWEEP_MIN_GAP_MS,
  CLASSMATES_LIMIT,
  INCOMING_LIMIT,
  MY_CHALLENGES_LIMIT,
  ARENA_NOTES_LIMIT,
  ARENA_NOTE_TYPES,
};
