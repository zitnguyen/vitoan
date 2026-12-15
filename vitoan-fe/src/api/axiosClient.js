import axios from "axios";
import { API_BASE, BASE_URL, assetUrl } from "../lib/assetUrl.js";

const axiosClient = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  timeout: 15000,
});


// Khi web chạy dưới đường dẫn con (vd /vitoan/), ảnh lưu trong CSDL dạng "/uploads/.." phải được gắn
// tiền tố khi hiển thị; ngược lại khi gửi lên máy chủ thì bỏ tiền tố để CSDL luôn lưu dạng gốc
// (dùng chung được giữa máy dev chạy ở "/" và bản trên VPS).
const ASSET_PREFIXES = ["/uploads/"];
const isAsset = (v) => typeof v === "string" && ASSET_PREFIXES.some((p) => v.startsWith(p));
function mapStrings(value, fn) {
  if (typeof value === "string") return fn(value);
  if (Array.isArray(value)) return value.map((v) => mapStrings(v, fn));
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    const out = {};
    for (const k of Object.keys(value)) out[k] = mapStrings(value[k], fn);
    return out;
  }
  return value;
}
const addBase = (v) => (isAsset(v) ? assetUrl(v) : v);
const stripBase = (v) => (typeof v === "string" && v.startsWith(BASE_URL + "uploads/") ? "/" + v.slice(BASE_URL.length) : v);

function getStoredAuth() {
  try {
    return JSON.parse(localStorage.getItem("vitoan_auth") || "null");
  } catch {
    return null;
  }
}

function setStoredAuth(auth) {
  if (auth) localStorage.setItem("vitoan_auth", JSON.stringify(auth));
  else localStorage.removeItem("vitoan_auth");
}

let refreshPromise = null;

axiosClient.interceptors.request.use((config) => {
  if (BASE_URL !== "/" && config.data && typeof config.data === "object") config.data = mapStrings(config.data, stripBase);
  const auth = getStoredAuth();
  if (auth?.accessToken) {
    config.headers.Authorization = `Bearer ${auth.accessToken}`;
  }
  return config;
});

axiosClient.interceptors.response.use(
  (response) => (BASE_URL === "/" ? response.data : mapStrings(response.data, addBase)),
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const message = error.response?.data?.message || error.message;

    if (status === 401 && !original._retry && !original.url.includes("/auth/")) {
      original._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = axiosClient.post("/auth/refresh").finally(() => {
            refreshPromise = null;
          });
        }
        const refreshed = await refreshPromise;
        const auth = getStoredAuth();
        setStoredAuth({ ...auth, accessToken: refreshed.data.accessToken });
        original.headers.Authorization = `Bearer ${refreshed.data.accessToken}`;
        return axiosClient(original);
      } catch {
        setStoredAuth(null);
      }
    }

    error.apiMessage = message;
    return Promise.reject(error);
  }
);

export { getStoredAuth, setStoredAuth };
export default axiosClient;
