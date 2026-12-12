import { json, authenticate, loadProgress, saveProgress, findLesson, canComplete, lessonView } from "../lib/course.mjs";

// Trình phát báo đã xem 90% -> máy chủ kiểm tra rồi mới ghi "đã xong".
export default async (req) => {
  if (req.method !== "POST") return json({ error: "Dùng POST" }, 405);
  try {
    const user = await authenticate(req);
    const { n } = await req.json().catch(() => ({}));
    const lesson = findLesson(n);
    if (!lesson) return json({ error: "Không có bài này" }, 404);
    const prog = await loadProgress(user.email);
    if (!prog.done.includes(lesson.n)) {
      const why = canComplete(lesson, prog, user.role);
      if (why) return json({ error: why }, 409);
      prog.done.push(lesson.n);
      await saveProgress(user.email, prog);
    }
    return json({ lessons: lessonView(prog, user.role) });
  } catch (e) {
    return json({ error: e.message, email: e.email }, e.status || 500);
  }
};

export const config = { path: "/api/progress" };
