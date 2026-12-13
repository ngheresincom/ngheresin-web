// GET /api/lessons — trả về danh sách bài + trạng thái khóa/mở của người đang đăng nhập.
// Không có mã video trong phản hồi.
import { COURSE, json, requireUser, getProgress, lessonList, isAdmin } from "../lib/course.mjs";

export default async (req) => {
  const { u, error } = await requireUser(req);
  if (error) return error;
  const p = await getProgress(u);
  return json({ course: COURSE.title, email: u.email, name: u.name, admin: isAdmin(u), lessons: lessonList(u, p) });
};
export const config = { path: "/api/lessons" };
