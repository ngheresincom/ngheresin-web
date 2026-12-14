import { json, fail, requireAdmin, adminOverview, saveSettings, activate, revoke, cancelOrder, httpError } from "../lib/dang-ky.mjs";

// Trang quản trị: GET xem tổng quan; POST { action, ... } để thay đổi.
export default async (req) => {
  try {
    await requireAdmin(req);
    if (req.method === "POST") {
      const b = await req.json().catch(() => ({}));
      if (b.action === "settings") await saveSettings(b);
      else if (b.action === "activate") await activate(b.email, { via: b.code ? "admin" : "manual", orderCode: b.code || null });
      else if (b.action === "revoke") await revoke(b.email);
      else if (b.action === "cancel") await cancelOrder(b.code);
      else throw httpError(400, "Không rõ thao tác");
    }
    return json(await adminOverview());
  } catch (e) {
    return fail(e);
  }
};

export const config = { path: "/api/admin" };
