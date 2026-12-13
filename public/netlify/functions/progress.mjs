// POST /api/progress {lesson} — đánh dấu đã xem xong (trình duyệt gọi khi video chạy tới 90%).
// Máy chủ chỉ chấp nhận nếu bài đã mở khóa và đã trôi đủ thời gian kể từ lúc bắt đầu xem.
import { json, requireUser, getProgress, saveProgress, unlocked, findLesson, watchedEnough, lessonList } from "../lib/course.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const { u, error } = await requireUser(req);
  if (error) return error;
  const { lesson: n } = await req.json().catch(() => ({}));
  const lesson = findLesson(n);
  if (!lesson) return json({ error: "no_lesson" }, 404);
  const p = await getProgress(u);
  if (!unlocked(u, p, lesson.n)) return json({ error: "locked" }, 403);
  if (!watchedEnough(lesson, p.started?.[lesson.n])) return json({ error: "too_soon" }, 409);
  if (!p.done.includes(lesson.n)) { p.done.push(lesson.n); await saveProgress(u, p); }
  return json({ ok: true, lessons: lessonList(u, p) });
};
export const config = { path: "/api/progress" };
