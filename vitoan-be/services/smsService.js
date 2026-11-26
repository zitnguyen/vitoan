
const { toE164 } = require("../utils/phone");

const TIMEOUT_MS = 10000;

function getProvider() {
  const provider = String(process.env.SMS_PROVIDER || "console").trim().toLowerCase();
  if (provider === "speedsms" && process.env.SPEEDSMS_TOKEN) return "speedsms";
  if (provider === "esms" && process.env.ESMS_API_KEY && process.env.ESMS_SECRET_KEY) return "esms";
  if (
    provider === "twilio" &&
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    (process.env.TWILIO_FROM || process.env.TWILIO_MESSAGING_SERVICE_SID)
  ) {
    return "twilio";
  }
  if (provider === "vonage" && process.env.VONAGE_API_KEY && process.env.VONAGE_API_SECRET) return "vonage";
  if (provider !== "console") {
    console.warn(`[smsService] SMS_PROVIDER="${provider}" không hợp lệ hoặc thiếu khóa API (chỉ nhận console | speedsms | esms | twilio | vonage) — dùng chế độ console`);
  }
  return "console";
}

async function sendViaTwilio(to, text) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const body = new URLSearchParams({ To: toE164(to), Body: text });
  if (process.env.TWILIO_MESSAGING_SERVICE_SID) body.set("MessagingServiceSid", process.env.TWILIO_MESSAGING_SERVICE_SID);
  else body.set("From", process.env.TWILIO_FROM);
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64")}`,
    },
    body,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 201 || res.status === 200) return { sent: true };
  return { sent: false, error: `${data.message || "twilio_failed"}${data.code ? ` (code ${data.code})` : ""}` };
}

// Vonage SMS API: số nhận dạng E.164 bỏ dấu "+"; status "0" là gửi thành công.
async function sendViaVonage(to, text) {
  const from = String(process.env.VONAGE_FROM || "ViToan").trim();
  const data = await postJson("https://rest.nexmo.com/sms/json", {
    api_key: process.env.VONAGE_API_KEY,
    api_secret: process.env.VONAGE_API_SECRET,
    from,
    to: toE164(to).replace(/^\+/, ""),
    text,
  });
  const msg = Array.isArray(data.messages) ? data.messages[0] : null;
  if (msg && String(msg.status) === "0") return { sent: true };
  return { sent: false, error: msg ? `${msg["error-text"] || "vonage_failed"} (status ${msg.status})` : data.raw || "vonage_failed" };
}

function buildOtpSmsText(code) {
  if (getProvider() === "speedsms") return `ViToan Ma xac nhan cua ban la ${code}`;
  if (getProvider() === "esms") return `Ma Xac Nhan cua ban la ${code}`;
  return `ViToan: Ma xac nhan cua ban la ${code}. Co hieu luc 15 phut. Khong chia se ma nay cho bat ky ai.`;
}

async function postJson(url, body, headers = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text.slice(0, 200) };
  }
}

async function sendViaSpeedSms(to, text) {
  const token = process.env.SPEEDSMS_TOKEN;
  const body = { to: [to], content: text, sms_type: Number(process.env.SPEEDSMS_TYPE || 2) };
  const sender = String(process.env.SPEEDSMS_SENDER || "").trim();
  if (sender) body.sender = sender;
  const data = await postJson(
    "https://api.speedsms.vn/index.php/sms/send",
    body,
    { Authorization: `Basic ${Buffer.from(`${token}:x`).toString("base64")}` }
  );
  if (data.status === "success") return { sent: true };
  return { sent: false, error: data.message || data.raw || "speedsms_failed" };
}

async function sendViaEsms(to, text) {
  const body = {
    ApiKey: process.env.ESMS_API_KEY,
    SecretKey: process.env.ESMS_SECRET_KEY,
    Phone: to,
    Content: text,
    SmsType: String(process.env.ESMS_SMS_TYPE || "8"),
    IsUnicode: "0",
    Sandbox: process.env.ESMS_SANDBOX === "1" ? "1" : "0",
  };
  if (process.env.ESMS_BRANDNAME) body.Brandname = process.env.ESMS_BRANDNAME;
  const data = await postJson("https://rest.esms.vn/MainService.svc/json/SendMultipleMessage_V4_post_json/", body);
  if (String(data.CodeResult) === "100") return { sent: true };
  return { sent: false, error: data.ErrorMessage || data.raw || `esms_${data.CodeResult}` };
}

// Trả về { provider, sent, error? }. "console" coi như đã gửi (chỉ in ra log).
async function sendSms({ to, text }) {
  const provider = getProvider();
  if (provider === "console") {
    console.info(`[smsService] SMS_PROVIDER=console — tin nhắn tới ${to}: ${text}`);
    return { provider, sent: true };
  }
  try {
    const senders = { speedsms: sendViaSpeedSms, esms: sendViaEsms, twilio: sendViaTwilio, vonage: sendViaVonage };
    const result = await senders[provider](to, text);
    if (!result.sent) console.error(`[smsService] ${provider} gửi thất bại:`, result.error);
    return { provider, ...result };
  } catch (err) {
    console.error(`[smsService] ${provider} lỗi:`, err?.message);
    return { provider, sent: false, error: err?.message || "send_failed" };
  }
}

module.exports = { sendSms, getProvider, buildOtpSmsText };
