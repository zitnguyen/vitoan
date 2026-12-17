// An toàn cho trẻ nhỏ: nhận diện bằng luật (không nhờ bộ lọc của AI) các tin em đang buồn/bị bắt nạt hoặc gửi thông tin cá nhân.
// Gặp các tin này thì trợ lý trả lời cố định, dịu dàng và KHÔNG gọi AI.

// Bỏ dấu + chữ thường để bắt được cả khi em gõ không dấu ("bi bat nat").
const plain = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d");

const DISTRESS = [
  /bat nat/, /\bbi\b.{0,15}\b(danh|chui|doa|ep|ghet|xam hai)\b/, /\b(danh|chui|doa|ep) em\b/, /bo me danh/, /ba me danh/, /xam hai/,
  /buon qua/, /buon lam/, /em buon\b/, /\bkhoc\b/, /muon chet/, /khong muon song/, /tu lam dau/, /khong ai choi voi/, /\bem (rat |dang )?so (lam|qua)\b/,
];
// "tự tử/tự sát" kiểm trên chữ có dấu vì không dấu trùng với "từ từ".
const SELF_HARM = /tự tử|tự sát|tự vẫn/;

// Số điện thoại, email, địa chỉ nhà, mật khẩu.
const PHONE = /(?:\+?84|0)[\s.-]?\d(?:[\s.-]?\d){8,9}/g;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const PII_WORDS = [/so nha\b/, /dia chi/, /nha em o\b/, /nha em o so/, /mat khau/, /so dien thoai/, /so dt\b/, /\bsdt\b/, /\bzalo\b/, /\bfacebook\b/, /truong em hoc o/];

const DISTRESS_REPLY =
  "💛 Cú rất tiếc khi nghe em buồn hoặc không vui. Em không có lỗi gì đâu!\n" +
  "👉 Em hãy kể ngay với cô giáo hoặc bố mẹ nhé, người lớn sẽ giúp em.\n" +
  "👉 Nếu em đang bị đau hoặc thấy nguy hiểm, hãy gọi 111 (tổng đài bảo vệ trẻ em, miễn phí) hoặc nhờ người lớn gọi giúp.\n" +
  "Khi em thấy khá hơn, cú sẵn sàng giúp em học Toán và Tiếng Việt nhé!";

const PII_REPLY =
  "🔒 Em ơi, em đừng gửi địa chỉ nhà, số điện thoại, email hay mật khẩu cho ai trên mạng nhé, kể cả cú!\n" +
  "Cú chỉ cần câu hỏi về Toán hoặc Tiếng Việt thôi. Em hỏi cú một câu nào!";

function maskPersonalInfo(text) {
  return String(text || "").replace(PHONE, "[đã ẩn]").replace(EMAIL, "[đã ẩn]");
}

// Trả { kind, reply } nếu tin cần xử lý riêng, null nếu cho AI trả lời bình thường.
function screenMessage(text) {
  const p = plain(text);
  if (SELF_HARM.test(String(text).toLowerCase()) || DISTRESS.some((re) => re.test(p))) return { kind: "distress", reply: DISTRESS_REPLY };
  PHONE.lastIndex = 0;
  EMAIL.lastIndex = 0;
  if (PHONE.test(String(text)) || EMAIL.test(String(text)) || PII_WORDS.some((re) => re.test(p))) return { kind: "pii", reply: PII_REPLY };
  return null;
}

module.exports = { screenMessage, maskPersonalInfo };
