import { fail, handleSepay } from "../lib/dang-ky.mjs";

// Nhận thông báo tiền vào từ SePay (chỉ chạy khi đã cài biến SEPAY_API_KEY).
export default async (req) => {
  if (req.method !== "POST") return new Response("SePay webhook", { status: 200 });
  try {
    return await handleSepay(req);
  } catch (e) {
    console.error(e);
    return fail(e);
  }
};

export const config = { path: "/api/sepay" };
