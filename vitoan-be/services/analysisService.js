const Question = require("../models/Question");
const Lesson = require("../models/Lesson");
const Chapter = require("../models/Chapter");

function levelRemark(percent) {
  if (percent >= 90) return { level: "Xuất sắc", message: "Em nắm rất chắc kiến thức, tiếp tục phát huy nhé!" };
  if (percent >= 80) return { level: "Tốt", message: "Em làm tốt lắm, chỉ còn vài chỗ nhỏ cần chú ý." };
  if (percent >= 65) return { level: "Khá", message: "Em đã hiểu phần lớn kiến thức, hãy ôn lại các phần còn sai." };
  if (percent >= 50) return { level: "Đạt", message: "Em cần ôn thêm lý thuyết và luyện tập các phần còn yếu." };
  return { level: "Cần cố gắng", message: "Em nên xem lại video, lý thuyết rồi luyện tập thêm trước khi làm lại." };
}

async function breakdownByLesson(answers) {
  const questionIds = answers.map((a) => a.question?._id || a.question);
  const questions = await Question.find({ _id: { $in: questionIds } }).select("lesson").lean();
  // Câu riêng của đề kiểm tra không thuộc bài học nào → bỏ qua khi gom theo bài.
  const lessonOfQuestion = new Map(questions.filter((q) => q.lesson).map((q) => [String(q._id), String(q.lesson)]));
  const lessons = await Lesson.find({ _id: { $in: [...new Set(lessonOfQuestion.values())] } })
    .select("title chapter order")
    .lean();
  const lessonMap = new Map(lessons.map((l) => [String(l._id), l]));
  const chapters = await Chapter.find({ _id: { $in: lessons.map((l) => l.chapter).filter(Boolean) } }).select("order").lean();
  const chapterOrder = new Map(chapters.map((c) => [String(c._id), c.order ?? 0]));

  const groups = new Map();
  for (const a of answers) {
    const lessonId = lessonOfQuestion.get(String(a.question?._id || a.question));
    if (!lessonId) continue;
    const l = lessonMap.get(lessonId);
    const g = groups.get(lessonId) || {
      lesson: lessonId,
      title: l?.title || "",
      sortKey: [l?.chapter ? chapterOrder.get(String(l.chapter)) ?? 0 : 999, l?.order ?? 0],
      total: 0,
      wrong: 0,
    };
    g.total += 1;
    if (!a.correct) g.wrong += 1;
    groups.set(lessonId, g);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, correctPercent: Math.round(((g.total - g.wrong) / g.total) * 100) }))
    // Sắp theo thứ tự bài trong chương trình (chủ đề → bài), không theo tỉ lệ đúng.
    .sort((x, y) => x.sortKey[0] - y.sortKey[0] || x.sortKey[1] - y.sortKey[1])
    .map(({ sortKey, ...g }, i) => ({ ...g, position: i + 1 }));
}

async function buildTestFeedback(attempt, previousAttempts) {
  const percent = attempt.totalQuestions ? Math.round((attempt.score / attempt.totalQuestions) * 100) : 0;
  const byLesson = await breakdownByLesson(attempt.answers);
  const remarks = [];
  const { level, message } = levelRemark(percent);
  remarks.push(message);

  const prev = previousAttempts[0];
  if (prev) {
    const diff = attempt.score - prev.score;
    if (diff > 0) remarks.push(`Em đã tiến bộ hơn lần trước ${diff} câu đúng — rất đáng khen!`);
    else if (diff < 0) remarks.push(`Lần này ít hơn lần trước ${-diff} câu đúng, em hãy làm chậm và đọc kỹ đề hơn nhé.`);
    else remarks.push(percent === 100 ? "Em giữ được điểm tuyệt đối như lần trước — rất vững!" : "Kết quả bằng lần trước — ôn lại phần sai để lần sau cao hơn nhé.");
  }
  const best = Math.max(attempt.score, ...previousAttempts.map((a) => a.score));
  if (previousAttempts.length > 0 && attempt.score === best && attempt.score > prev.score) {
    remarks.push("Đây là điểm cao nhất của em ở bài kiểm tra này!");
  }

  const weak = byLesson.filter((g) => g.wrong > 0 && g.correctPercent < 80);
  if (weak.length > 0) {
    remarks.push(`Em cần ôn lại: ${weak.slice(0, 3).map((g) => `"${g.title}"`).join(", ")}.`);
  }
  const strong = byLesson.filter((g) => g.wrong === 0);
  if (strong.length > 0 && weak.length > 0) {
    remarks.push(`Em đã làm đúng hết phần ${strong.slice(0, 2).map((g) => `"${g.title}"`).join(", ")}.`);
  }

  const wrongNow = new Set(attempt.answers.filter((a) => !a.correct).map((a) => String(a.question?._id || a.question)));
  const repeatedWrong = new Set();
  for (const p of previousAttempts) {
    for (const a of p.answers || []) {
      const id = String(a.question?._id || a.question);
      if (!a.correct && wrongNow.has(id)) repeatedWrong.add(id);
    }
  }
  if (repeatedWrong.size > 0) {
    remarks.push(`Có ${repeatedWrong.size} câu em sai lặp lại nhiều lần — hãy xem kỹ phần giải thích của các câu này.`);
  }

  return {
    percent,
    level,
    remarks,
    byLesson,
    repeatedWrong: [...repeatedWrong],
    bestScore: best,
    attemptCount: previousAttempts.length + 1,
  };
}

// Gom lỗi sai theo bài / chủ đề.
// - Không truyền `review`: đếm mọi lần sai từ trước đến nay (báo cáo của quản trị).
// - Truyền `review` ({ dueIds, masteredIds } từ reviewState): chế độ "tiến độ của em". Mỗi bài đếm theo SỐ CÂU KHÁC NHAU:
//   total = số câu đã làm, wrong = số câu còn chưa nhớ chắc. Làm đúng lại một lần thì câu đó hết bị tính là sai.
// Tổng số câu, số lần sai và % đúng luôn tính theo từng lần trả lời, để cả mục dùng chung một con số.
async function weakKnowledge(attempts, { subject, grade, review } = {}) {
  const tally = new Map(); // questionId -> { total, wrong }
  for (const attempt of attempts) {
    for (const a of attempt.answers || []) {
      const id = String(a.question);
      const t = tally.get(id) || { total: 0, wrong: 0 };
      t.total += 1;
      if (!a.correct) t.wrong += 1;
      tally.set(id, t);
    }
  }
  const questions = await Question.find({ _id: { $in: [...tally.keys()] } })
    .select("lesson text type choices correctIndex correctIndexes correctText")
    .lean();
  const lessonIds = [...new Set(questions.filter((q) => q.lesson).map((q) => String(q.lesson)))];
  const lessonFilter = { _id: { $in: lessonIds } };
  if (subject) lessonFilter.subject = subject;
  if (grade) lessonFilter.grade = grade; // học sinh: chỉ gợi ý bài của lớp đang học
  const lessons = await Lesson.find(lessonFilter)
    .select("title chapter subject grade")
    .populate("subject", "name slug")
    .populate("grade", "name slug")
    .lean();
  const lessonMap = new Map(lessons.map((l) => [String(l._id), l]));
  const chapters = await Chapter.find({ _id: { $in: lessons.map((l) => l.chapter).filter(Boolean) } })
    .select("title")
    .lean();
  const chapterMap = new Map(chapters.map((c) => [String(c._id), c]));

  const byLesson = new Map();
  const questionStats = [];
  let totalAnswered = 0;
  let totalWrong = 0;
  let masteredCount = 0;
  for (const q of questions) {
    const lesson = lessonMap.get(String(q.lesson));
    if (!lesson) continue;
    const t = tally.get(String(q._id));
    const qid = String(q._id);
    totalAnswered += t.total;
    totalWrong += t.wrong;
    const key = String(lesson._id);
    const g = byLesson.get(key) || {
      lesson: key,
      title: lesson.title,
      subject: lesson.subject,
      grade: lesson.grade,
      chapter: lesson.chapter ? { _id: lesson.chapter, title: chapterMap.get(String(lesson.chapter))?.title || "" } : null,
      total: 0,
      wrong: 0,
    };
    // Câu còn phải ôn (chế độ tiến độ) hoặc câu từng sai (chế độ cũ)
    const open = review ? review.dueIds.has(qid) : t.wrong > 0;
    if (review) {
      g.total += 1;
      if (open) g.wrong += 1;
      if (review.masteredIds.has(qid)) masteredCount += 1;
    } else {
      g.total += t.total;
      g.wrong += t.wrong;
    }
    byLesson.set(key, g);
    if (open) {
      questionStats.push({
        question: { _id: q._id, text: q.text, type: q.type, choices: q.choices, correctIndex: q.correctIndex, correctIndexes: q.correctIndexes, correctText: q.correctText },
        lessonTitle: lesson.title,
        lesson: key,
        total: t.total,
        wrong: t.wrong,
      });
    }
  }

  const lessonsStats = [...byLesson.values()]
    .map((g) => ({ ...g, wrongPercent: Math.round((g.wrong / g.total) * 100) }))
    // Chế độ tiến độ: bài còn nhiều câu chưa nhớ nhất đứng đầu (khớp trang Ôn tập); chế độ cũ: theo tỉ lệ sai.
    .sort(review ? (a, b) => b.wrong - a.wrong || b.wrongPercent - a.wrongPercent : (a, b) => b.wrongPercent - a.wrongPercent || b.wrong - a.wrong);

  const chapterTally = new Map();
  for (const g of lessonsStats) {
    if (!g.chapter) continue;
    const key = String(g.chapter._id);
    const c = chapterTally.get(key) || { chapter: key, title: g.chapter.title, subject: g.subject, total: 0, wrong: 0 };
    c.total += g.total;
    c.wrong += g.wrong;
    chapterTally.set(key, c);
  }
  const chaptersStats = [...chapterTally.values()]
    .map((c) => ({ ...c, wrongPercent: Math.round((c.wrong / c.total) * 100) }))
    .sort((a, b) => b.wrongPercent - a.wrongPercent);

  const weakLessons = lessonsStats.filter((g) => g.wrong > 0 && (review ? true : g.wrongPercent >= 30));
  const needReview = lessonsStats.reduce((n, g) => n + (review ? g.wrong : 0), 0);
  const remarks = [];
  if (totalAnswered === 0) {
    remarks.push("Em chưa làm bài nào — hãy bắt đầu luyện tập để ViToan nhận xét nhé!");
  } else if (weakLessons.length === 0) {
    remarks.push("Em làm rất tốt, chưa có phần kiến thức nào hay sai. Tiếp tục giữ vững nhé!");
  } else if (review) {
    for (const g of weakLessons.slice(0, 3)) {
      remarks.push(`Còn ${g.wrong} câu em cần ôn lại ở "${g.title}"${g.chapter?.title ? ` (${g.chapter.title})` : ""}. Bấm Ôn lại để làm đúng lại nhé.`);
    }
  } else {
    for (const g of weakLessons.slice(0, 3)) {
      remarks.push(
        `Em hay sai ở "${g.title}"${g.chapter?.title ? ` (${g.chapter.title})` : ""}: sai ${g.wrong}/${g.total} câu (${g.wrongPercent}%). Hãy xem lại lý thuyết và luyện tập thêm.`
      );
    }
    if (chaptersStats[0] && chaptersStats[0].wrongPercent >= 30) {
      remarks.push(`Chủ đề cần chú ý nhất: "${chaptersStats[0].title}" (sai ${chaptersStats[0].wrongPercent}%).`);
    }
  }

  return {
    totalAnswered,
    totalWrong,
    correctPercent: totalAnswered ? Math.round(((totalAnswered - totalWrong) / totalAnswered) * 100) : 0,
    ...(review ? { needReview, mastered: masteredCount } : {}),
    remarks,
    lessons: lessonsStats,
    chapters: chaptersStats,
    frequentWrongQuestions: questionStats.sort((a, b) => b.wrong - a.wrong).slice(0, 8),
  };
}

// Câu "còn hợp lệ" để thống kê: câu còn tồn tại và thuộc bài của lớp em đang học.
// Mọi con số ở trang Thống kê đều chỉ tính các câu này, nên các thẻ, nhận xét và biểu đồ không bao giờ lệch nhau.
async function validQuestionIds(questionIds, grade) {
  if (!questionIds.length) return new Set();
  const questions = await Question.find({ _id: { $in: questionIds } }).select("_id lesson").lean();
  const lessonFilter = { _id: { $in: [...new Set(questions.filter((q) => q.lesson).map((q) => q.lesson))] } };
  if (grade) lessonFilter.grade = grade;
  const okLessons = new Set((await Lesson.find(lessonFilter).select("_id").lean()).map((l) => String(l._id)));
  return new Set(questions.filter((q) => q.lesson && okLessons.has(String(q.lesson))).map((q) => String(q._id)));
}

module.exports = { levelRemark, breakdownByLesson, buildTestFeedback, weakKnowledge, validQuestionIds };
