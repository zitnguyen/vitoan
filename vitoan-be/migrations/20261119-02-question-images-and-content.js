// Củng cố ngân hàng câu hỏi (11/2026):
//  - ghi ảnh minh hoạ SVG mới vào uploads/images/q2 và gắn vào câu hỏi (ảnh câu hỏi + ảnh từng đáp án);
//  - thay 24 ảnh "data:" cũ (vẽ bằng font emoji của máy, mỗi máy hiện một kiểu) bằng file ảnh thật;
//  - sửa vài câu sai/khó hiểu, thống nhất dấu "×" và dấu phẩy thập phân, xáo vị trí đáp án đúng lớp 2–5 (trước dồn hết vào ô B);
//  - thêm câu hỏi mới cho các bài lớp 2–5.
// Dữ liệu nằm trong migrations/data/20261119-02-questions.data (JSON). Chạy lại an toàn: câu mới trùng nội dung thì bỏ qua.
const fs = require("fs");
const path = require("path");
const Question = require("../models/Question");
const Lesson = require("../models/Lesson");

module.exports = {
  description: "Ảnh minh hoạ + sửa nội dung + câu hỏi mới lớp 2–5",
  async up() {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "data", "20261119-02-questions.data"), "utf8"));

    // 1) ảnh
    const dir = path.join(__dirname, "..", "uploads", "images", "q2");
    fs.mkdirSync(dir, { recursive: true });
    let written = 0;
    for (const [name, svg] of Object.entries(pkg.images)) {
      const file = path.join(dir, name);
      if (!fs.existsSync(file)) {
        fs.writeFileSync(file, svg, "utf8");
        written++;
      }
    }

    // 2) cập nhật câu cũ — trước đó lưu bản gốc các câu sẽ sửa vào reports/ để có thể khôi phục
    const ids = Object.keys(pkg.updates);
    const before = await Question.find({ _id: { $in: ids } }).lean();
    fs.mkdirSync(path.join(__dirname, "..", "reports"), { recursive: true });
    const backupFile = path.join(__dirname, "..", "reports", "backup-questions-20261119.txt");
    if (!fs.existsSync(backupFile)) fs.writeFileSync(backupFile, JSON.stringify(before));
    const ops = Object.entries(pkg.updates).map(([id, set]) => ({ updateOne: { filter: { _id: id }, update: { $set: set } } }));
    let modified = 0;
    for (let i = 0; i < ops.length; i += 500) {
      const r = await Question.bulkWrite(ops.slice(i, i + 500), { ordered: false });
      modified += r.modifiedCount || 0;
    }

    // 3) câu mới (nối vào cuối bài, bỏ qua nếu đã có câu cùng nội dung)
    const byLesson = {};
    for (const q of pkg.inserts) (byLesson[q.lesson] = byLesson[q.lesson] || []).push(q);
    let inserted = 0;
    for (const [lessonId, list] of Object.entries(byLesson)) {
      if (!(await Lesson.exists({ _id: lessonId }))) continue;
      const existing = await Question.find({ lesson: lessonId }).select("text order").lean();
      const texts = new Set(existing.map((q) => q.text.trim().toLowerCase()));
      let order = existing.reduce((m, q) => Math.max(m, q.order || 0), 0);
      const docs = list.filter((q) => !texts.has(q.text.trim().toLowerCase())).map((q) => ({ ...q, order: ++order }));
      if (docs.length) {
        await Question.insertMany(docs);
        inserted += docs.length;
      }
    }

    // 4) ẩn bài học rỗng tạo nhầm (không có câu hỏi, không thuộc chủ đề nào)
    let hidden = 0;
    for (const id of pkg.hideLessons || []) {
      const l = await Lesson.findById(id).select("chapter isPublished");
      if (l && !l.chapter && !(await Question.exists({ lesson: id }))) {
        l.isPublished = false;
        await l.save();
        hidden++;
      }
    }
    return `ghi ${written} ảnh, cập nhật ${modified} câu, thêm ${inserted} câu mới, ẩn ${hidden} bài rỗng`;
  },
};
