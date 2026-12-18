import { json, fail, requireAdmin, adminOverview, saveSettings, activate, revoke, cancelOrder, httpError, courseOf, courseStore } from "../lib/dang-ky.mjs";

// Trang quản trị: GET xem tổng quan; POST { action, ... } để thay đổi.
// Thêm ?khoa=bien để quản lý khóa Tranh biển Epoxy; không ghi gì là khóa Hoa khô.
export default async (req) => {
  try {
    await requireAdmin(req);
    const course = courseOf(req);
    if (req.method === "POST") {
      const b = await req.json().catch(() => ({}));
      if (b.action === "settings") await saveSettings(b, await courseStore(course));
      else if (b.action === "activate") await activate(b.email, { via: b.code ? "admin" : "manual", orderCode: b.code || null, course });
      else if (b.action === "revoke") await revoke(b.email, { course });
      else if (b.action === "cancel") await cancelOrder(b.code, { course });
      else throw httpError(400, "Không rõ thao tác");
    }
    return json(await adminOverview(course));
  } catch (e) {
    return fail(e);
  }
};

export const config = { path: "/api/admin" };
