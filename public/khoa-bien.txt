// Khóa "Tranh biển Epoxy" (Biển Online) – danh sách 21 bài và tiến độ học.
// File này chỉ chạy trên máy chủ Netlify, học viên không tải được.
// Ký link video dùng chung khóa ký Cloudflare với khóa Hoa khô (trong course.mjs).
import { createHash } from "node:crypto";

// ---------------------------------------------------------------------------
// 1. DANH SÁCH BÀI HỌC – BẠN SỬA Ở ĐÂY
// title: tên bài hiện trên trang (theo danh sách bạn gửi 18/12). Sửa chữ trong dấu ngoặc kép, giữ nguyên "Bài N — ".
// video: thay THAY-MA-VIDEO-BIEN-... bằng "Video ID" của video đó trên Cloudflare Stream.
// free: true – bài học thử: ai cũng xem được, không cần đăng nhập hay đăng ký. Bỏ dòng đó đi là khóa lại.
// minutes (không bắt buộc): độ dài bài, tính bằng phút, ví dụ  minutes: 18,
// Bài nào chưa có mã video thì học viên bấm vào sẽ thấy "Bài này chưa gắn mã video".
// ---------------------------------------------------------------------------
export const LESSONS = [
  { n: 1, title: "Bài 1 — Giới thiệu khóa học", video: "de1fc9ad18492c7a0be5e0d38f466611", free: true },
  { n: 2, title: "Bài 2 — Làm lót ly - tô màu nền", video: "04b8072554afdd4415a9c710e7b00265" },
  { n: 3, title: "Bài 3 — Hướng dẫn đổ epoxy resin lót ly", video: "cdaf27eee0a50ab5c7f61684adf968e5" },
  { n: 4, title: "Bài 4 — Làm đồng hồ sóng - tô màu", video: "b4584765e563147556acc2d6f5a4d40e" },
  { n: 5, title: "Bài 5 — Làm đồng hồ - Resin lớp 1", video: "fe09f574efdc08f2922d7fdc87fc3f42" },
  { n: 6, title: "Bài 6 — Làm đồng hồ - đổ lớp 2 resin", video: "c50271c569a9f8e0c9ddf2d5d5bf4602" },
  { n: 7, title: "Bài 7 — Làm tranh biển đơn giản - đắp cát", video: "44a0d4f999e4687f09e64eca096bb92e" },
  { n: 8, title: "Bài 8 — Tô màu tranh đơn giản", video: "1367f9eec17eec13fbe9e701924bc5f8" },
  { n: 9, title: "Bài 9 — Đổ resin tranh biển lớp 1", video: "6a3f0c78a2f6e48ab086b1d0e61da28f" },
  { n: 10, title: "Bài 10 — Đổ resin, làm sóng lớp 2", video: "ae41f634931802629fe3433ee38052ea" },
  { n: 11, title: "Bài 11 — Hoàn thiện sản phẩm căn bản", video: "e4197a1f134dcbdeb8660600ccb90816" },
  { n: 12, title: "Bài 12 — Tranh biển và đá - đắp đá", video: "284a2011b5f9d4d6613593b64a07609d" },
  { n: 13, title: "Bài 13 — Tô màu tranh nâng cao", video: "770c60fae772876fd3389a42efae4c82" },
  { n: 14, title: "Bài 14 — Đổ resin lớp 1", video: "95c29bf3453772e5a4417387d7ff70cc" },
  { n: 15, title: "Bài 15 — Đổ resin lớp 2", video: "a5bfb5ee9080fa56f1f12ba85a1965f6" },
  { n: 16, title: "Bài 16 — Tranh đảo nâng cao - cắt xốp", video: "4a014a899c971fe683ab73928316d7a6" },
  { n: 17, title: "Bài 17 — Trét thạch cao, làm địa hình nâng cao", video: "0409a6e960a4cff5478abd32bffe4d63" },
  { n: 18, title: "Bài 18 — Tô màu đảo nâng cao", video: "f6fd063bd62cbdcba817bce52a3e45f1" },
  { n: 19, title: "Bài 19 — Tô màu biển nâng cao", video: "7cdc9c374bab545723fa4ca000625239" },
  { n: 20, title: "Bài 20 — Đổ resin lớp 1", video: "58ddf3bf568fabda95b63f33c44bb37c" },
  { n: 21, title: "Bài 21 — Làm hiệu ứng bề mặt nâng cao", video: "7ec3c53da94b04604beb32b202c9c035" },
];

const MIN_WATCH_RATIO = 0.6;

// ---------------------------------------------------------------------------
// 2. TIẾN ĐỘ HỌC (kho riêng "bien-progress", không lẫn với khóa Hoa khô)
// ---------------------------------------------------------------------------
async function defaultStore() {
  if (globalThis.__bienTestStore) return globalThis.__bienTestStore; // chỉ dùng khi chạy thử trên máy
  const { getStore } = await import("@netlify/blobs");
  return getStore({ name: "bien-progress", consistency: "strong" });
}
const keyFor = (email) => createHash("sha256").update(email).digest("hex");

export async function loadProgress(email, store) {
  store ||= await defaultStore();
  const data = await store.get(keyFor(email), { type: "json" });
  return { done: [], opened: {}, ...(data || {}) };
}
export async function saveProgress(email, prog, store) {
  store ||= await defaultStore();
  await store.setJSON(keyFor(email), prog);
}

export const isUnlocked = (n, prog, role) => role === "admin" || n === 1 || prog.done.includes(n - 1);

export function lessonView(prog, role) {
  return LESSONS.map((l) => ({
    n: l.n,
    title: l.title,
    minutes: l.minutes || null,
    free: Boolean(l.free),
    done: prog.done.includes(l.n),
    unlocked: Boolean(l.free) || isUnlocked(l.n, prog, role),
  }));
}

export function canComplete(lesson, prog, role, now = Date.now()) {
  if (!isUnlocked(lesson.n, prog, role)) return "Bài này chưa mở";
  const opened = prog.opened[lesson.n];
  if (!opened) return "Chưa mở video bài này";
  if (role !== "admin" && lesson.minutes && now - opened < lesson.minutes * 60_000 * MIN_WATCH_RATIO)
    return "Chưa xem đủ thời lượng";
  return null;
}

export const findLesson = (n) => LESSONS.find((l) => l.n === Number(n));
