// Nhận xét AI cho một lượt làm bài: viết một lần rồi lưu vào lượt làm, mở lại không gọi model nữa.
const { chatCompletion } = require("./gemini");

async function attemptReview(Model, attempt, what) {
  if (attempt.aiReview) return { review: attempt.aiReview };
  const wrong = attempt.answers
    .filter((a) => !a.correct && a.question)
    .map((a) => `- ${a.question.text}${a.question.explanation ? ` (Kiến thức: ${a.question.explanation})` : ""}`)
    .join("\n");
  const prompt = `Học sinh tiểu học vừa ${what}, đúng ${attempt.score}/${attempt.totalQuestions} câu.
${wrong ? `Các câu làm sai:\n${wrong}` : "Học sinh làm đúng hết tất cả các câu."}
Hãy viết nhận xét gồm 2-3 ý ngắn, mỗi ý một dòng, không đánh số, không dùng ký hiệu markdown: khen đúng chỗ, chỉ ra điểm cần cải thiện (nếu có) và nội dung nên ôn lại. Bài làm là chọn/điền đáp án trên máy: chỉ nhận xét dựa trên dữ liệu ở trên, không nhắc đến chữ viết hay điều không có trong dữ liệu. Xưng "cú", gọi học sinh là "em", tiếng Việt thân thiện.`;
  const review = await chatCompletion([{ role: "user", content: prompt }], { maxTokens: 300 });
  await Model.updateOne({ _id: attempt._id }, { aiReview: review }, { timestamps: false });
  return { review };
}

module.exports = { attemptReview };
