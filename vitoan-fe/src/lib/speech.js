import { API_BASE } from "./assetUrl.js";
let currentAudio = null;

export function speak(text) {
  if (!text) return;
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.src = "";
  }
  const audio = new Audio(`${API_BASE}/tts/speak?text=${encodeURIComponent(text)}`);
  currentAudio = audio;
  audio.play().catch(() => {
  });
}

export function stopSpeaking() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.src = "";
    currentAudio = null;
  }
}

export function speakQuestionText(text) {
  speak(text.replace(/___/g, "").replace(/\n/g, " "));
}

export const FILL_TYPES = ["fill_blank", "listen_fill"];
