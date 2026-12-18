import { handle } from "../lib/offline-bien.mjs";

// Đăng ký giữ chỗ khóa offline Biển Epoxy resin (trang khoa-offline-bien.html).
// GET: số chỗ còn lại. POST { action: "register" | "paid" | "lookup" }.
// Quản trị: GET ?list=1, POST { action: "set", code, status } (cần đăng nhập email quản trị).
export default handle;

export const config = { path: "/api/dang-ky-offline" };
