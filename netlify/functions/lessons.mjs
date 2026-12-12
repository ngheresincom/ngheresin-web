import { json, authenticate, loadProgress, lessonView } from "../lib/course.mjs";

export default async (req) => {
  try {
    const user = await authenticate(req);
    const prog = await loadProgress(user.email);
    return json({ email: user.email, admin: user.role === "admin", lessons: lessonView(prog, user.role) });
  } catch (e) {
    return json({ error: e.message, email: e.email }, e.status || 500);
  }
};

export const config = { path: "/api/lessons" };
