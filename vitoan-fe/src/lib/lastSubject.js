const KEY = "vitoan_last_subject";

export function getLastSubject() {
  try {
    return localStorage.getItem(KEY) || null;
  } catch {
    return null;
  }
}

export function setLastSubject(slug) {
  if (!slug) return;
  try {
    localStorage.setItem(KEY, slug);
  } catch {
    // trình duyệt chặn lưu trữ: bỏ qua
  }
}
