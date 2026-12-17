import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "tailwindcss";
import autoprefixer from "autoprefixer";

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Thư viện lớn tách riêng: ít đổi nên trình duyệt giữ cache lâu, mỗi lần cập nhật chỉ tải lại phần code của web.
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          socket: ["socket.io-client"],
        },
      },
    },
  },
  css: {
    postcss: {
      plugins: [tailwindcss, autoprefixer],
    },
  },
  server: {
    host: true,
    port: 5178,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://localhost:9002",
        changeOrigin: true,
        secure: false,
      },
      "/socket.io": {
        target: "http://localhost:9002",
        ws: true,
        changeOrigin: true,
      },
      "/uploads": {
        target: "http://localhost:9002",
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
