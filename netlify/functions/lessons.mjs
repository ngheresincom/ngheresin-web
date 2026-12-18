import { lessonsFor } from "../lib/bai-hoc.mjs";
import { json, fail, authenticate, getUser, getOrder, getSettings, openOrder, settingsReady, mailEnabled, courseOf, courseStore } from "../lib/dang-ky.mjs";

// Trạng thái của người đang đăng nhập: đã có quyền học thì trả danh sách bài,
// chưa có thì trả giá, đơn đăng ký và thông tin chuyển khoản. ?khoa=bien cho khóa biển.
export default async (req) => {
  try {
    const course = courseOf(req);
    const L = lessonsFor(course);
    const user = await authenticate(req, course);
    if (user.role) {
      const prog = await L.loadProgress(user.email);
      return json({ email: user.email, access: true, admin: user.role === "admin", lessons: L.lessonView(prog, user.role) });
    }
    const store = await courseStore(course);
    const [u, settings] = await Promise.all([getUser(user.email, store), getSettings(store, course)]);
    let live = await getOrder(u.order, store);
    if (live?.status === "cancelled") live = null;
    let pay = null;
    if (live && live.status !== "paid" && settingsReady(settings)) ({ order: live, pay } = await openOrder(user.email, { course })); // cập nhật giá nếu xưởng vừa đổi
    return json({
      email: user.email,
      access: false,
      lessons: L.LESSONS.map((l) => ({ n: l.n, title: l.title, minutes: l.minutes || null, free: Boolean(l.free), done: false, unlocked: Boolean(l.free) })),
      price: settingsReady(settings) ? settings.price : null,
      order: live ? { code: live.code, status: live.status, amount: live.amount } : null,
      pay,
      mail: mailEnabled(),
    });
  } catch (e) {
    return fail(e);
  }
};

export const config = { path: "/api/lessons" };
