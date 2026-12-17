// Sau khi web được cập nhật, tab đang mở vẫn chạy mã cũ. So tên file JS chính trong index.html
// trên máy chủ với bản đang chạy; khác nhau thì tải lại trang (chỉ gọi ở lúc an toàn, không giữa bài).
import { BASE_URL } from "./assetUrl.js";

const CHECK_EVERY_MS = 60 * 1000;
const bundleOf = (html) => html.match(/assets\/index-[\w-]+\.js/)?.[0];

const running = typeof document !== "undefined" ? bundleOf(document.querySelector('script[type="module"][src]')?.getAttribute("src") || "") : null;
let lastCheck = Date.now();
let outdated = false;

async function hasNewVersion(force) {
  if (!running || outdated) return outdated; // chạy bằng Vite dev thì không có file băm tên
  if (!force && Date.now() - lastCheck < CHECK_EVERY_MS) return false;
  lastCheck = Date.now();
  try {
    const res = await fetch(`${BASE_URL}index.html`, { cache: "no-store" });
    const latest = res.ok ? bundleOf(await res.text()) : null;
    outdated = !!latest && latest !== running;
  } catch {
    // mất mạng: để lần sau kiểm tra
  }
  return outdated;
}

/** Có bản mới thì tải lại trang và trả về true. */
export async function reloadIfOutdated({ force = false } = {}) {
  if (!(await hasNewVersion(force))) return false;
  window.location.reload();
  return true;
}
