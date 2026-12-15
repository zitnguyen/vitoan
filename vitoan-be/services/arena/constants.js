const ARENA_SIZE = 10; // [ĐT] mỗi lượt 10 câu
const QUESTION_SECONDS = 30; // [ĐT] 30 giây mỗi câu
const ANSWER_GRACE_SECONDS = 3; // cho trễ thêm 3 giây vì mạng chậm khi nhận thời gian trả lời
const CHOICE_TYPES = ["multiple_choice", "true_false", "listen_choice"]; // loại câu được dùng (câu nghe chỉ khi admin bật)
const DIFFICULTY_RANK = { easy: 0, medium: 1, hard: 2 }; // thứ tự xếp đề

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

// ----- Đấu trực tuyến -----
const LIVE_WAIT_SECONDS = 120; // [ĐT] phòng chờ đối thủ tối đa 2 phút
const LIVE_PLAY_MINUTES = 30; // đã ghép được thì có 30 phút để đấu
const LIVE_IDLE_FORFEIT_MS = 2 * 60 * 1000; // đối thủ không hoạt động quá 2 phút → xử thua
const LIVE_STALE_GRACE_MS = 10 * 60 * 1000; // phòng chờ hết hạn quá 10 phút thì xoá
const LIVE_QUESTION_SECONDS = 20; // trận realtime: mỗi câu 20 giây, cả hai cùng thấy một câu
const LIVE_START_DELAY_MS = 3000; // đủ hai bạn trong phòng thì đợi 3 giây rồi ra câu 1
const LIVE_REVEAL_MS = 2200; // hiện đáp án đúng 2,2 giây rồi sang câu kế
const LIVE_RECONNECT_MS = 20000; // mất kết nối quá 20 giây → xử thua

// ----- Bậc hạng  -----
const TIERS = [
  { key: "dong", name: "Đồng", min: 0, emoji: "🥉" },
  { key: "bac", name: "Bạc", min: 150, emoji: "🥈" },
  { key: "vang", name: "Vàng", min: 400, emoji: "🥇" },
  { key: "bachkim", name: "Bạch kim", min: 800, emoji: "💠" },
  { key: "kimcuong", name: "Kim cương", min: 1500, emoji: "💎" },
];

// ----- Tác vụ định kỳ & giới hạn danh sách -----
const JOB_EVERY_MS = 5 * 60 * 1000; // 5 phút dọn thách đấu quá hạn một lần
const SWEEP_MIN_GAP_MS = 30 * 1000; // không dọn lại nếu vừa dọn trong 30 giây
const CLASSMATES_LIMIT = 60; // số bạn
const INCOMING_LIMIT = 10; // số lời thách đang chờ hiện ở sảnh
const MY_CHALLENGES_LIMIT = 8; //
const ARENA_NOTES_LIMIT = 12; //
const ARENA_NOTE_TYPES = [
  "challenge",
  "challenge-result",
  "challenge-closed",
  "arena-live",
];

module.exports = {
  LIVE_QUESTION_SECONDS,
  LIVE_START_DELAY_MS,
  LIVE_REVEAL_MS,
  LIVE_RECONNECT_MS,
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
