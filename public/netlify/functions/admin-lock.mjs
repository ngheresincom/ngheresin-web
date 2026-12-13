// POST /api/admin-lock — chỉ email trong ADMIN_EMAILS gọi được.
// Bật requireSignedURLs cho cả 12 video, để không ai xem được bằng link công khai.
import { json, verifyGoogle, isAdmin, lockAllVideos } from "../lib/course.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const u = await verifyGoogle(req);
  if (!u) return json({ error: "signin" }, 401);
  if (!isAdmin(u)) return json({ error: "admin_only" }, 403);
  return json({ results: await lockAllVideos() });
};
export const config = { path: "/api/admin-lock" };
