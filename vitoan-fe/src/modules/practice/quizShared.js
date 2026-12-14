import { FILL_TYPES } from "../../lib/speech.js";

export const POINTS_PER_CORRECT = 10;

export const PERFECT_BONUS = 20;

export function toPayloadAnswer(question, value) {
  if (question.type === "multi_choice") return { question: question._id, selectedIndexes: Array.isArray(value) ? value : [] };
  return FILL_TYPES.includes(question.type)
    ? { question: question._id, textAnswer: (value || "").trim() }
    : { question: question._id, selectedIndex: value ?? -1 };
}

export function formatDuration(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
