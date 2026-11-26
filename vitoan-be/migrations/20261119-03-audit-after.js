// Xuất lại báo cáo câu hỏi sau khi củng cố (reports/question-audit.txt) — chỉ đọc.
const audit = require("./20261118-01-audit-questions");

module.exports = { description: "Báo cáo câu hỏi sau khi củng cố (chỉ đọc)", up: audit.up };
