import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext.jsx";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

export const isGoogleAuthEnabled = Boolean(CLIENT_ID);

export default function GoogleSignInButton({ onSuccess, onError }) {
  const { loginWithGoogle } = useAuth();
  const buttonRef = useRef(null);
  const [ready, setReady] = useState(false);
  // Callback giữ trong ref: cha tạo hàm mới mỗi lần gõ phím, không được để effect khởi tạo lại nút Google
  const cbRef = useRef({ loginWithGoogle, onSuccess, onError });
  cbRef.current = { loginWithGoogle, onSuccess, onError };

  useEffect(() => {
    if (!CLIENT_ID) return;

    let cancelled = false;

    function init() {
      if (cancelled || !window.google?.accounts?.id || !buttonRef.current) return;
      window.google.accounts.id.initialize({
        client_id: CLIENT_ID,
        callback: async (response) => {
          try {
            const user = await cbRef.current.loginWithGoogle(response.credential);
            cbRef.current.onSuccess?.(user);
          } catch (err) {
            cbRef.current.onError?.(err.apiMessage || "Đăng nhập Google thất bại");
          }
        },
      });
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: "outline",
        size: "large",
        width: 320,
        text: "continue_with",
        locale: "vi",
      });
      setReady(true);
    }

    if (window.google?.accounts?.id) {
      init();
    } else {
      const interval = setInterval(() => {
        if (window.google?.accounts?.id) {
          clearInterval(interval);
          init();
        }
      }, 200);
      return () => {
        cancelled = true;
        clearInterval(interval);
      };
    }

    return () => {
      cancelled = true;
    };
  }, []);

  if (!CLIENT_ID) return null;

  return (
    // min-h = chiều cao nút Google (44px): giữ chỗ từ đầu nên form bên dưới không bị đẩy xuống khi nút tải xong
    <div className="relative flex min-h-[44px] flex-col items-center">
      {!ready && <div aria-hidden className="absolute inset-x-0 top-0 mx-auto h-10 w-[320px] max-w-full animate-pulse rounded-md bg-slate-100" />}
      <div ref={buttonRef} className="relative" />
    </div>
  );
}
