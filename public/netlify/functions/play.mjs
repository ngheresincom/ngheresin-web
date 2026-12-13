// POST /api/play {lesson} — kiểm tra quyền mua + thứ tự bài, rồi ký link Cloudflare Stream hết hạn sau 5 phút.
import { json, requireUser, getProgress, saveProgress, unlocked, findLesson, signedEmbed } from "../lib/course.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const { u, error } = await requireUser(req);
  if (error) return error;
  const { lesson: n } = await req.json().catch(() => ({}));
  const lesson = findLesson(n);
  if (!lesson) return json({ error: "no_lesson" }, 404);
  const p = await getProgress(u);
  if (!unlocked(u, p, lesson.n)) return json({ error: "locked" }, 403);
  // ghi lại lúc bắt đầu xem (dùng để kiểm tra thời gian xem tối thiểu)
  p.started = p.started || {};
  if (!p.started[lesson.n]) { p.started[lesson.n] = Date.now(); await saveProgress(u, p); }
  let signed;
  try { signed = await signedEmbed(lesson.video); } catch (e) { console.error(e); return json({ error: "sign_failed" }, 502); }
  const { url, expires } = signed;
  return json({ n: lesson.n, title: lesson.title, url, expires });
};
export const config = { path: "/api/play" };
