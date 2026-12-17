// Kết nối socket.io của Đấu trường (cùng nơi với API; chạy local thì đi qua proxy của Vite).
import { io } from "socket.io-client";
import { BASE_URL } from "../../lib/assetUrl.js";
import { arenaService } from "../../api/services";

function socketOrigin() {
  const api = import.meta.env.VITE_API_URL;
  return api && /^https?:\/\//.test(api) ? new URL(api).origin : window.location.origin;
}

const readToken = () => {
  try {
    return JSON.parse(localStorage.getItem("vitoan_auth") || "null")?.accessToken || "";
  } catch {
    return "";
  }
};

export function openArenaSocket() {
  let retried = false;
  const socket = io(socketOrigin(), { auth: (cb) => cb({ token: readToken() }), transports: ["websocket", "polling"], path: `${BASE_URL}socket.io` });
  // Token hết hạn: gọi một API bất kỳ để hệ thống tự làm mới token, rồi nối lại một lần.
  socket.on("connect_error", (err) => {
    if (err?.message === "unauthorized" && !retried) {
      retried = true;
      arenaService.overview().catch(() => {}).finally(() => socket.connect());
    }
  });
  return socket;
}
