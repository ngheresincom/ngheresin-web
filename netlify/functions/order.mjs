import { json, fail, authenticate, openOrder, reportPaid, courseOf } from "../lib/dang-ky.mjs";

// { action: "open" } – tạo/lấy đơn và thông tin chuyển khoản; { action: "paid" } – báo đã chuyển.
// ?khoa=bien cho khóa biển.
export default async (req) => {
  if (req.method !== "POST") return json({ error: "Dùng POST" }, 405);
  try {
    const course = courseOf(req);
    const user = await authenticate(req, course);
    if (user.role) return json({ access: true });
    const { action } = await req.json().catch(() => ({}));
    if (action === "paid") {
      const order = await reportPaid(user.email, { course });
      return json({ order: { code: order.code, status: order.status, amount: order.amount } });
    }
    const { order, pay } = await openOrder(user.email, { course });
    return json({ order: { code: order.code, status: order.status, amount: order.amount }, pay });
  } catch (e) {
    return fail(e);
  }
};

export const config = { path: "/api/order" };
