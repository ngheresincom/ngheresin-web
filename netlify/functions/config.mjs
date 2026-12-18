import { lessonsFor } from "../lib/bai-hoc.mjs";
import { json, env, mailEnabled, courseOf } from "../lib/dang-ky.mjs";

// Thông tin công khai: Client ID Google, có bật mã email không, và tên các bài
// (lấy từ course.mjs, hoặc khoa-bien.mjs khi có ?khoa=bien; mã video không gửi ra).
export default async (req) =>
  json({
    googleClientId: env("GOOGLE_CLIENT_ID"),
    emailLogin: mailEnabled(),
    lessons: lessonsFor(courseOf(req)).LESSONS.map((l) => ({ n: l.n, title: l.title, free: Boolean(l.free) })),
  });

export const config = { path: "/api/config" };
