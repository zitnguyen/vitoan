// Menu của học sinh, xếp theo nghiệp vụ: HỌC (bài học → ôn tập → kiểm tra → tiến độ) → THI ĐẤU → PHẦN THƯỞNG.
// Thanh trên (máy tính) và thanh dưới (điện thoại) cùng dùng một nguồn này.
import { Home, BookOpen, GraduationCap, ClipboardCheck, Gamepad2, Target, Gift, Award, Trophy, Divide, BookOpenText, BarChart3 } from "../ui/icons.jsx";

const gradeBase = (user) => (user?.grade?.slug ? `/lop/${user.grade.slug}` : null);

export const HOME_ITEM = { to: "/", label: "Trang chủ", Icon: Home, color: "text-primary", match: /^\/$/ };

// "Học bài" mở ra hai môn để bé vào thẳng Toán hoặc Tiếng Việt
export const studyGroup = (user) => {
  const base = gradeBase(user);
  const hint = user?.grade?.name ? `Video và bài tập ${user.grade.name}` : "Chọn lớp để bắt đầu";
  return {
    label: "Học bài",
    Icon: GraduationCap,
    color: "text-sky-500",
    match: /^\/(lop|bai|chon-lop)\b/,
    items: [
      { to: base ? `${base}/toan` : "/chon-lop", label: "Học Toán", hint, Icon: Divide, color: "text-sky-500", match: /^\/lop\/[^/]+\/toan/ },
      { to: base ? `${base}/tieng-viet` : "/chon-lop", label: "Học Tiếng Việt", hint, Icon: BookOpenText, color: "text-orange-500", match: /^\/lop\/[^/]+\/tieng-viet/ },
    ],
  };
};

export const REVIEW_ITEM = { to: "/on-tap", label: "Ôn tập", hint: "Làm lại câu sai, ôn theo chủ đề", Icon: BookOpen, color: "text-pink-500", match: /^\/on-(tap|lai)/ };
export const TEST_ITEM = { to: "/kiem-tra", label: "Kiểm tra", hint: "Đề có tính giờ và chấm điểm", Icon: ClipboardCheck, color: "text-violet-500", match: /^\/kiem-tra/ };
export const PROGRESS_ITEM = { to: "/thong-ke", label: "Tiến độ", hint: "Kết quả, chỗ hay sai, lịch sử làm bài", Icon: BarChart3, color: "text-emerald-500", match: /^\/(thong-ke|lich-su)/ };

export const ARENA_GROUP = {
  label: "Đấu trường",
  Icon: Gamepad2,
  color: "text-rose-500",
  match: /^\/(dau-truong|xep-hang)/,
  items: [
    { to: "/dau-truong", label: "Thi đấu", hint: "Đấu luyện nhanh, đấu với bạn", Icon: Gamepad2, color: "text-rose-500", match: /^\/dau-truong/ },
    { to: "/xep-hang", label: "Xếp hạng", hint: "So tài cùng các bạn", Icon: Trophy, color: "text-amber-500", match: /^\/xep-hang/ },
  ],
};

export const REWARD_GROUP = {
  label: "Phần thưởng",
  Icon: Gift,
  color: "text-orange-500",
  match: /^\/(nhiem-vu|doi-qua|thanh-tich)/,
  items: [
    { to: "/nhiem-vu", label: "Nhiệm vụ", hint: "Làm xong là được thưởng", Icon: Target, color: "text-orange-500", match: /^\/nhiem-vu/ },
    { to: "/doi-qua", label: "Đổi quà", hint: "Dùng điểm thưởng", Icon: Gift, color: "text-pink-500", match: /^\/doi-qua/ },
    { to: "/thanh-tich", label: "Thành tích", hint: "Huy hiệu em đã đạt", Icon: Award, color: "text-amber-500", match: /^\/thanh-tich/ },
  ],
};
