import { lessonsFor } from "../lib/bai-hoc.mjs";
import { json, fail, requireLearner, courseOf } from "../lib/dang-ky.mjs";

// Trình phát báo đã xem 90% -> máy chủ kiểm tra rồi mới ghi "đã xong". ?khoa=bien cho khóa biển.
export default async (req) => {
  if (req.method !== "POST") return json({ error: "Dùng POST" }, 405);
  try {
    const course = courseOf(req);
    const L = lessonsFor(course);
    const user = await requireLearner(req, course);
    const { n } = await req.json().catch(() => ({}));
    const lesson = L.findLesson(n);
    if (!lesson) return json({ error: "Không có bài này" }, 404);
    const prog = await L.loadProgress(user.email);
    if (!prog.done.includes(lesson.n)) {
      const why = L.canComplete(lesson, prog, user.role);
      if (why) return json({ error: why }, 409);
      prog.done.push(lesson.n);
      await L.saveProgress(user.email, prog);
    }
    return json({ lessons: L.lessonView(prog, user.role) });
  } catch (e) {
    return fail(e);
  }
};

export const config = { path: "/api/progress" };
