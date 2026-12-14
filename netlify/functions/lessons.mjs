import { loadProgress, lessonView, LESSONS } from "../lib/course.mjs";
import { json, fail, authenticate, getUser, getOrder, getSettings, openOrder, settingsReady, mailEnabled } from "../lib/dang-ky.mjs";

const locked = () => LESSONS.map((l) => ({ n: l.n, title: l.title, minutes: l.minutes || null, done: false, unlocked: false }));

// Trạng thái của người đang đăng nhập: đã có quyền học thì trả danh sách bài,
// chưa có thì trả giá, đơn đăng ký và thông tin chuyển khoản.
export default async (req) => {
  try {
    const user = await authenticate(req);
    if (user.role) {
      const prog = await loadProgress(user.email);
      return json({ email: user.email, access: true, admin: user.role === "admin", lessons: lessonView(prog, user.role) });
    }
    const [u, settings] = await Promise.all([getUser(user.email), getSettings()]);
    let live = await getOrder(u.order);
    if (live?.status === "cancelled") live = null;
    let pay = null;
    if (live && live.status !== "paid" && settingsReady(settings)) ({ order: live, pay } = await openOrder(user.email)); // cập nhật giá nếu xưởng vừa đổi
    return json({
      email: user.email,
      access: false,
      lessons: locked(),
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
