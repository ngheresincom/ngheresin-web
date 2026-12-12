import { json, authenticate, loadProgress, saveProgress, isUnlocked, findLesson, signStreamToken, streamIframeUrl, LINK_TTL_SECONDS } from "../lib/course.mjs";

// Kiểm tra quyền rồi ký link Cloudflare Stream hết hạn sau 5 phút.
export default async (req) => {
  if (req.method !== "POST") return json({ error: "Dùng POST" }, 405);
  try {
    const user = await authenticate(req);
    const { n } = await req.json().catch(() => ({}));
    const lesson = findLesson(n);
    if (!lesson) return json({ error: "Không có bài này" }, 404);
    const prog = await loadProgress(user.email);
    if (!isUnlocked(lesson.n, prog, user.role)) return json({ error: "Xem xong bài trước để mở bài này" }, 403);
    if (/^THAY-MA-VIDEO/.test(lesson.video)) return json({ error: "Bài này chưa gắn mã video" }, 503);
    prog.opened[lesson.n] ||= Date.now();
    await saveProgress(user.email, prog);
    const url = streamIframeUrl(signStreamToken(lesson.video));
    return json({ n: lesson.n, title: lesson.title, iframe: url, expiresIn: LINK_TTL_SECONDS });
  } catch (e) {
    return json({ error: e.message, email: e.email }, e.status || 500);
  }
};

export const config = { path: "/api/play" };
