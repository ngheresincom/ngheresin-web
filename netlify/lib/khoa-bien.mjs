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
  { n: 1, title: "Bài 1 — Giới thiệu khóa học", video: "THAY-MA-VIDEO-BIEN-1", free: true },
  { n: 2, title: "Bài 2 — Làm lót ly - tô màu nền", video: "THAY-MA-VIDEO-BIEN-2" },
  { n: 3, title: "Bài 3 — Hướng dẫn đổ epoxy resin lót ly", video: "THAY-MA-VIDEO-BIEN-3" },
  { n: 4, title: "Bài 4 — Làm đồng hồ sóng - tô màu", video: "THAY-MA-VIDEO-BIEN-4" },
  { n: 5, title: "Bài 5 — Làm đồng hồ - Resin lớp 1", video: "THAY-MA-VIDEO-BIEN-5" },
  { n: 6, title: "Bài 6 — Làm đồng hồ - đổ lớp 2 resin", video: "THAY-MA-VIDEO-BIEN-6" },
  { n: 7, title: "Bài 7 — Làm tranh biển đơn giản - đắp cát", video: "THAY-MA-VIDEO-BIEN-7" },
  { n: 8, title: "Bài 8 — Tô màu tranh đơn giản", video: "THAY-MA-VIDEO-BIEN-8" },
  { n: 9, title: "Bài 9 — Đổ resin tranh biển lớp 1", video: "THAY-MA-VIDEO-BIEN-9" },
  { n: 10, title: "Bài 10 — Đổ resin, làm sóng lớp 2", video: "THAY-MA-VIDEO-BIEN-10" },
  { n: 11, title: "Bài 11 — Hoàn thiện sản phẩm căn bản", video: "THAY-MA-VIDEO-BIEN-11" },
  { n: 12, title: "Bài 12 — Tranh biển và đá - đắp đá", video: "THAY-MA-VIDEO-BIEN-12" },
  { n: 13, title: "Bài 13 — Tô màu tranh nâng cao", video: "THAY-MA-VIDEO-BIEN-13" },
  { n: 14, title: "Bài 14 — Đổ resin lớp 1", video: "THAY-MA-VIDEO-BIEN-14" },
  { n: 15, title: "Bài 15 — Đổ resin lớp 2", video: "THAY-MA-VIDEO-BIEN-15" },
  { n: 16, title: "Bài 16 — Tranh đảo nâng cao - cắt xốp", video: "THAY-MA-VIDEO-BIEN-16" },
  { n: 17, title: "Bài 17 — Trét thạch cao, làm địa hình nâng cao", video: "THAY-MA-VIDEO-BIEN-17" },
  { n: 18, title: "Bài 18 — Tô màu đảo nâng cao", video: "THAY-MA-VIDEO-BIEN-18" },
  { n: 19, title: "Bài 19 — Tô màu biển nâng cao", video: "THAY-MA-VIDEO-BIEN-19" },
  { n: 20, title: "Bài 20 — Đổ resin lớp 1", video: "THAY-MA-VIDEO-BIEN-20" },
  { n: 21, title: "Bài 21 — Làm hiệu ứng bề mặt nâng cao", video: "THAY-MA-VIDEO-BIEN-21" },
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
