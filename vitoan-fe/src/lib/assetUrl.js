// Web có thể chạy ở gốc "/" (máy dev) hoặc dưới đường dẫn con, vd "/vitoan/" trên zchess.edu.vn.
// BASE_URL do Vite đặt theo `base` trong vite.config.js.
export const BASE_URL = import.meta.env.BASE_URL || "/";

/** Gắn tiền tố BASE_URL cho đường dẫn tuyệt đối trong web ("/mascot/..", "/uploads/..", "/avatars/.."). */
export function assetUrl(url) {
  if (!url || typeof url !== "string" || BASE_URL === "/") return url;
  if (!url.startsWith("/") || url.startsWith("//") || url.startsWith(BASE_URL)) return url;
  return BASE_URL + url.slice(1);
}

/** Gốc API: "/api" khi dev, "/vitoan/api" khi chạy dưới /vitoan/ (hoặc VITE_API_URL nếu đặt riêng). */
export const API_BASE = import.meta.env.VITE_API_URL || `${BASE_URL}api`;

/** basename cho React Router ("/vitoan" hoặc "/") */
export const ROUTER_BASENAME = BASE_URL === "/" ? "/" : BASE_URL.replace(/\/$/, "");

// Gắn tiền tố cho mọi đường dẫn ảnh "/uploads/.." trong dữ liệu máy chủ trả về (API và socket).
export function mapStrings(value, fn) {
  if (typeof value === "string") return fn(value);
  if (Array.isArray(value)) return value.map((v) => mapStrings(v, fn));
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    const out = {};
    for (const k of Object.keys(value)) out[k] = mapStrings(value[k], fn);
    return out;
  }
  return value;
}
const addBase = (v) => (typeof v === "string" && v.startsWith("/uploads/") ? assetUrl(v) : v);
export const withAssetBase = (data) => (BASE_URL === "/" ? data : mapStrings(data, addBase));
