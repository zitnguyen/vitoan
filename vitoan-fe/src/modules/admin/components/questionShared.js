export const TYPE_LABELS = {
  multiple_choice: "Trắc nghiệm (chọn 1 đáp án)",
  multi_choice: "Chọn nhiều đáp án",
  true_false: "Đúng / Sai",
  fill_blank: "Điền vào chỗ trống",
  listen_choice: "Nghe rồi chọn đáp án",
  listen_fill: "Nghe rồi điền",
};

export const isRight = (q, ci) => (q.type === "multi_choice" ? (q.correctIndexes || []).includes(ci) : ci === q.correctIndex);

export const DIFFICULTY_LABEL = { easy: "Dễ", medium: "Trung bình", hard: "Khó" };

export const FILL_TYPES = ["fill_blank", "listen_fill"];

export const LISTEN_TYPES = ["listen_choice", "listen_fill"];

export const EMPTY_FORM = {
  type: "multiple_choice",
  text: "",
  audioText: "",
  imageUrl: "",
  choices: ["", "", "", ""],
  choiceImages: ["", "", "", ""],
  correctIndex: 0,
  correctIndexes: [],
  correctText: "",
  explanation: "",
  difficulty: "easy",
};
