import { json, readSession, adminEmails } from "../lib/dang-ky.mjs";

// Trả { admin: true } khi người đang đăng nhập dùng email quản trị (biến ADMIN_EMAILS).
// Các trang khóa học gọi hàm này để biết có hiện nút "Trang quản lý" hay không.
// Dữ liệu quản lý vẫn được từng hàm /api/admin, /api/dang-ky-offline kiểm tra quyền riêng.
export default async (req) => {
  try {
    const auth = req.headers.get("authorization") || "";
    const email = await readSession(auth.startsWith("Bearer ") ? auth.slice(7) : "");
    return json({ admin: adminEmails().includes(String(email).toLowerCase()) });
  } catch {
    return json({ admin: false });
  }
};

export const config = { path: "/api/la-quan-tri" };
