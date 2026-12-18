import { signStreamToken, streamIframeUrl, LINK_TTL_SECONDS } from "../lib/course.mjs";
import { lessonsFor } from "../lib/bai-hoc.mjs";
import { json, fail, requireLearner, authenticate, courseOf } from "../lib/dang-ky.mjs";

// Kiểm tra quyền rồi ký link Cloudflare Stream hết hạn sau 5 phút. ?khoa=bien cho khóa biển.
// Bài có free: true (học thử) thì ai cũng xem được, không cần đăng nhập.
export default async (req) => {
  if (req.method !== "POST") return json({ error: "Dùng POST" }, 405);
  try {
    const course = courseOf(req);
    const L = lessonsFor(course);
    const { n } = await req.json().catch(() => ({}));
    const free = L.findLesson(n)?.free;
    if (free) {
      const lesson = L.findLesson(n);
      if (/^THAY-MA-VIDEO/.test(lesson.video)) return json({ error: "Bài này chưa gắn mã video" }, 503);
      const user = await authenticate(req, course).catch(() => null);
      if (user?.role) {
        const prog = await L.loadProgress(user.email);
        prog.opened[lesson.n] ||= Date.now();
        await L.saveProgress(user.email, prog);
      }
      const url = streamIframeUrl(signStreamToken(lesson.video));
      return json({ n: lesson.n, title: lesson.title, iframe: url, expiresIn: LINK_TTL_SECONDS, free: true });
    }
    const user = await requireLearner(req, course);
    const lesson = L.findLesson(n);
    if (!lesson) return json({ error: "Không có bài này" }, 404);
    const prog = await L.loadProgress(user.email);
    if (!L.isUnlocked(lesson.n, prog, user.role)) return json({ error: "Xem xong bài trước để mở bài này" }, 403);
    if (/^THAY-MA-VIDEO/.test(lesson.video)) return json({ error: "Bài này chưa gắn mã video" }, 503);
    prog.opened[lesson.n] ||= Date.now();
    await L.saveProgress(user.email, prog);
    const url = streamIframeUrl(signStreamToken(lesson.video));
    return json({ n: lesson.n, title: lesson.title, iframe: url, expiresIn: LINK_TTL_SECONDS });
  } catch (e) {
    return fail(e);
  }
};

export const config = { path: "/api/play" };
