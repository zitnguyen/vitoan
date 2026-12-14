// ============================================================================
// AI HỖ TRỢ HỌC: gợi ý câu hỏi (không lộ đáp án) và đọc chữ thành tiếng.
// ============================================================================
const Question = require("../models/Question");
const Lesson = require("../models/Lesson");
const { chatCompletion } = require("./ai/gemini");
const { HttpError, badRequest, notFound } = require("../utils/httpError");
const { assertStudentGrade, assertLessonVisible } = require("../utils/gradeAccess");

const CACHE_MAX = 500; // giữ tối đa 500 mục trong bộ nhớ, đầy thì xoá hết
const TTS_MAX_TEXT = 500;
const TTS_MAX_CHUNK = 190; // Google TTS nhận tối đa ~200 ký tự mỗi lần

const hintCache = new Map(); // questionId -> gợi ý
const ttsCache = new Map(); // văn bản -> âm thanh mp3

function remember(cache, key, value) {
  if (cache.size > CACHE_MAX) cache.clear();
  cache.set(key, value);
}

// ----- Gợi ý AI cho một câu hỏi -----
async function requestHint(question) {
  const choicesText = question.choices?.length ? `Các lựa chọn: ${question.choices.join(", ")}.` : "";
  const prompt = `Học sinh tiểu học đang làm câu hỏi luyện tập: "${question.text}". ${choicesText}
Hãy đưa ra một gợi ý NGẮN GỌN (1-2 câu), thân thiện, giúp em suy nghĩ đúng hướng để tự tìm ra đáp án.
Tuyệt đối KHÔNG được nói ra đáp án đúng hoặc gợi ý trực tiếp phương án nào đúng. Dùng tiếng Việt, giọng điệu vui vẻ, khích lệ, phù hợp với trẻ em.`;
  const hint = await chatCompletion([{ role: "user", content: prompt }], { maxTokens: 120 });
  return hint || "Xin lỗi, hiện AI chưa nghĩ ra gợi ý cho câu này.";
}

async function getHint(user, questionId) {
  if (!process.env.GEMINI_API_KEY) throw new HttpError(503, "Tính năng gợi ý AI chưa được cấu hình");
  const question = await Question.findById(questionId);
  if (!question) throw notFound("Không tìm thấy câu hỏi");
  const lesson = await Lesson.findById(question.lesson).select("isTrial grade isPublished");
  if (!user && !lesson?.isTrial) throw new HttpError(401, "Vui lòng đăng nhập để dùng gợi ý AI");
  await assertStudentGrade(user, lesson?.grade);
  assertLessonVisible(user, lesson);
  const key = String(question._id);
  if (!hintCache.has(key)) remember(hintCache, key, await requestHint(question));
  return { hint: hintCache.get(key) };
}

// ----- Đọc chữ thành tiếng (Google Translate TTS) -----
function splitIntoChunks(text) {
  const sentences = text.split(/(?<=[.!?,])\s+/);
  const chunks = [];
  let current = "";
  for (const sentence of sentences) {
    if ((current + " " + sentence).trim().length > TTS_MAX_CHUNK) {
      if (current) chunks.push(current.trim());
      current = sentence;
      while (current.length > TTS_MAX_CHUNK) {
        chunks.push(current.slice(0, TTS_MAX_CHUNK));
        current = current.slice(TTS_MAX_CHUNK);
      }
    } else {
      current = (current + " " + sentence).trim();
    }
  }
  if (current) chunks.push(current.trim());
  return chunks.length ? chunks : [text.slice(0, TTS_MAX_CHUNK)];
}

async function fetchChunkAudio(chunk, idx, total) {
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q=${encodeURIComponent(chunk)}&total=${total}&idx=${idx}&textlen=${chunk.length}`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
      Referer: "https://translate.google.com/",
    },
  });
  if (!res.ok) throw new Error(`TTS upstream trả về ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

// Trả về âm thanh mp3 của đoạn văn (đã cache).
async function speech(rawText) {
  const text = String(rawText || "").trim();
  if (!text) throw badRequest("Thiếu tham số text");
  const key = text.slice(0, TTS_MAX_TEXT);
  if (!ttsCache.has(key)) {
    const chunks = splitIntoChunks(key);
    const buffers = [];
    for (let i = 0; i < chunks.length; i++) buffers.push(await fetchChunkAudio(chunks[i], i, chunks.length));
    remember(ttsCache, key, Buffer.concat(buffers));
  }
  return ttsCache.get(key);
}

module.exports = { getHint, speech };
