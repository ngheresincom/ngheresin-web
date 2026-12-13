// GET /api/config — trả Google Client ID (thông tin công khai) để trang đăng nhập dùng,
// nhờ vậy không phải sửa file HTML khi đổi Client ID.
export default async () =>
  new Response(JSON.stringify({ googleClientId: (Netlify.env.get("GOOGLE_CLIENT_ID") || "").trim() }), {
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
export const config = { path: "/api/config" };
