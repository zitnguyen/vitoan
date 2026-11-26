export const SEMESTER_RANGE = { 1: "T9 – T1", 2: "T2 – T5" };

export function currentSemester(date = new Date()) {
  const m = date.getMonth() + 1;
  return m >= 2 && m <= 5 ? 2 : 1;
}
