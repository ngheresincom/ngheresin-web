import { lessonsFor } from "../lib/bai-hoc.mjs";
import { json, env, mailEnabled, courseOf, getSettings } from "../lib/dang-ky.mjs";

// Thông tin công khai: Client ID Google, có bật mã email không, tên các bài
// (lấy từ course.mjs, hoặc khoa-bien.mjs khi có ?khoa=bien; mã video không gửi ra)
// và học phí, để khung đăng ký hiện được cả khi chưa đăng nhập.
export default async (req) => {
  const course = courseOf(req);
  let price = 0;
  try {
    price = Number((await getSettings(undefined, course)).price) || 0;
  } catch {
    price = 0; // chưa đọc được học phí thì trang tự báo "Xưởng đang cập nhật học phí"
  }
  return json({
    googleClientId: env("GOOGLE_CLIENT_ID"),
    emailLogin: mailEnabled(),
    price,
    lessons: lessonsFor(course).LESSONS.map((l) => ({ n: l.n, title: l.title, free: Boolean(l.free) })),
  });
};

export const config = { path: "/api/config" };
