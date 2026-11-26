// Xuất báo cáo toàn bộ câu hỏi + ảnh hiện có ra reports/question-audit.txt (JSON; đuôi .txt để nodemon không tự khởi động lại). Chỉ đọc, không sửa dữ liệu.
const fs = require("fs");
const path = require("path");
const Question = require("../models/Question");
const Lesson = require("../models/Lesson");
const Chapter = require("../models/Chapter");
const Grade = require("../models/Grade");
const Subject = require("../models/Subject");
const ReviewContent = require("../models/ReviewContent");

const ROOT = path.join(__dirname, "..");
const exists = (url) => !url || /^https?:/i.test(url) || fs.existsSync(path.join(ROOT, url.replace(/^\//, "")));

module.exports = {
  description: "Báo cáo câu hỏi và ảnh (chỉ đọc)",
  async up() {
    const [grades, subjects, chapters, lessons, reviews, questions] = await Promise.all([
      Grade.find().lean(),
      Subject.find().lean(),
      Chapter.find().lean(),
      Lesson.find().lean(),
      ReviewContent.find().select("lesson imageUrl content examples").lean(),
      Question.find().lean(),
    ]);
    const by = (arr) => new Map(arr.map((x) => [String(x._id), x]));
    const G = by(grades);
    const S = by(subjects);
    const C = by(chapters);
    const L = by(lessons);
    const R = new Map(reviews.map((r) => [String(r.lesson), r]));
    const qCount = {};
    questions.forEach((q) => (qCount[String(q.lesson)] = (qCount[String(q.lesson)] || 0) + 1));

    const out = {
      generatedAt: new Date(),
      lessons: lessons.map((l) => ({
        _id: l._id,
        title: l.title,
        order: l.order,
        isPublished: l.isPublished,
        grade: G.get(String(l.grade))?.name,
        subject: S.get(String(l.subject))?.name,
        chapter: C.get(String(l.chapter))?.title || C.get(String(l.chapter))?.name,
        questions: qCount[String(l._id)] || 0,
        reviewImage: R.get(String(l._id))?.imageUrl || "",
        hasReview: !!R.get(String(l._id)),
      })),
      questions: questions.map((q) => {
        const l = L.get(String(q.lesson));
        return {
          _id: q._id,
          lesson: q.lesson,
          testOnly: !!q.testOnly,
          grade: l ? G.get(String(l.grade))?.name : null,
          subject: l ? S.get(String(l.subject))?.name : null,
          lessonTitle: l?.title,
          type: q.type,
          text: q.text,
          audioText: q.audioText,
          choices: q.choices,
          correctIndex: q.correctIndex,
          correctIndexes: q.correctIndexes,
          correctText: q.correctText,
          explanation: q.explanation,
          difficulty: q.difficulty,
          imageUrl: q.imageUrl,
          imageMissing: !exists(q.imageUrl),
          choiceImages: q.choiceImages,
          choiceImagesMissing: (q.choiceImages || []).filter((u) => u && !exists(u)).length,
        };
      }),
    };
    fs.mkdirSync(path.join(ROOT, "reports"), { recursive: true });
    fs.writeFileSync(path.join(ROOT, "reports", "question-audit.txt"), JSON.stringify(out, null, 1));
    const withImg = questions.filter((q) => q.imageUrl || (q.choiceImages || []).some(Boolean)).length;
    return `${questions.length} câu hỏi, ${withImg} câu có ảnh, ${lessons.length} bài học`;
  },
};
