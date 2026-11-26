let apiPromise = null;

export function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(window.YT);
    };
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(tag);
  });
  return apiPromise;
}

export function withStart(url, seconds) {
  const s = Math.floor(seconds || 0);
  if (!url || s <= 0) return url;
  return `${url}${url.includes("?") ? "&" : "?"}start=${s}`;
}

// Link nhúng + bật JS API (bắt buộc để đọc được thời gian đang xem).
export function withJsApi(url) {
  if (!url || !url.includes("youtube.com/embed/")) return url;
  if (url.includes("enablejsapi=1")) return url;
  return `${url}${url.includes("?") ? "&" : "?"}enablejsapi=1&rel=0`;
}

const TICK_MS = 1000;
const FLUSH_MS = 5000;

export function trackYouTube(iframe, { bucketSeconds = 10, startAt = 0, onTick, onFlush }) {
  let player = null;
  let tickTimer = null;
  let flushTimer = null;
  let cancelled = false;
  let pending = new Set();
  let lastPosition = 0;
  let duration = 0;

  function currentPosition() {
    const t = Math.floor(player?.getCurrentTime?.() || 0);
    return t > 0 ? t : lastPosition;
  }

  function tick() {
    if (!player?.getCurrentTime) return;
    const position = currentPosition();
    duration = Math.floor(player.getDuration() || duration);
    // Chỉ tính đoạn đang phát liền mạch (không tính khi vừa tua nhảy xa).
    const bucket = Math.floor(position / bucketSeconds);
    const counted = Math.abs(position - lastPosition) <= 3;
    if (counted) pending.add(bucket);
    lastPosition = position;
    onTick?.({ position, duration, bucket: counted ? bucket : null });
  }

  function flush(final = false) {
    if (!player?.getCurrentTime) return;
    const buckets = [...pending];
    pending = new Set();
    onFlush?.({ buckets, position: currentPosition(), duration, final });
  }

  function onPageHide() {
    if (tickTimer) tick();
    flush(true);
  }
  function onVisibility() {
    if (document.visibilityState === "hidden") onPageHide();
  }
  window.addEventListener("pagehide", onPageHide);
  document.addEventListener("visibilitychange", onVisibility);

  function stopTimers() {
    clearInterval(tickTimer);
    clearInterval(flushTimer);
    tickTimer = null;
    flushTimer = null;
  }

  loadYouTubeApi().then((YT) => {
    if (cancelled || !iframe) return;
    player = new YT.Player(iframe, {
      events: {
        onReady: () => {
          duration = Math.floor(player.getDuration() || 0);
          lastPosition = startAt;
          onTick?.({ position: startAt, duration, bucket: null });
        },
        onStateChange: (e) => {
          if (e.data === YT.PlayerState.PLAYING) {
            lastPosition = currentPosition();
            if (!tickTimer) tickTimer = setInterval(tick, TICK_MS);
            if (!flushTimer) flushTimer = setInterval(() => flush(), FLUSH_MS);
          } else if (e.data === YT.PlayerState.PAUSED || e.data === YT.PlayerState.ENDED) {
            tick();
            stopTimers();
            flush();
          }
        },
      },
    });
  });

  return () => {
    cancelled = true;
    stopTimers();
    window.removeEventListener("pagehide", onPageHide);
    document.removeEventListener("visibilitychange", onVisibility);
    try {
      flush();
    } catch {
      // player có thể đã bị huỷ
    }
  };
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}
