// Phần dùng chung cho các hàm máy chủ của khóa học.
// File này CHỈ chạy trên máy chủ Netlify: mã video không bao giờ gửi thẳng xuống trình duyệt,
// trình duyệt chỉ nhận link đã ký (Cloudflare Stream), hết hạn sau vài phút.
import { getStore } from "@netlify/blobs";

/* ---------- 1. DANH SÁCH BÀI HỌC ----------
   video:   mã video (Video ID) trong Cloudflare Stream
   minutes: độ dài bài (phút), dùng để chặn việc bấm "xong" khi chưa xem đủ thời gian.
            Để 0 nếu chưa biết. */
export const COURSE = {
  slug: "resin-hoa-kho-pho-cap",
  title: "Resin hoa khô Phổ Cập",
  lessons: [
    { n: 1,  title: "Bài 1 — Vật liệu, dụng cụ và an toàn", video: "THAY-MA-VIDEO-1",  minutes: 0 },
    { n: 2,  title: "Bài 2 — Chọn và chuẩn bị hoa khô",     video: "THAY-MA-VIDEO-2",  minutes: 0 },
    { n: 3,  title: "Bài 3 — Tỉ lệ pha resin",               video: "THAY-MA-VIDEO-3",  minutes: 0 },
    { n: 4,  title: "Bài 4 — Khuôn và cách sắp hoa",         video: "THAY-MA-VIDEO-4",  minutes: 0 },
    { n: 5,  title: "Bài 5 — Đổ lớp đầu tiên",               video: "THAY-MA-VIDEO-5",  minutes: 0 },
    { n: 6,  title: "Bài 6 — Các cách xử lý bọt",            video: "THAY-MA-VIDEO-6",  minutes: 0 },
    { n: 7,  title: "Bài 7 — Đổ các lớp tiếp theo",          video: "THAY-MA-VIDEO-7",  minutes: 0 },
    { n: 8,  title: "Bài 8 — Tháo khuôn",                    video: "THAY-MA-VIDEO-8",  minutes: 0 },
    { n: 9,  title: "Bài 9 — Mài thô",                       video: "THAY-MA-VIDEO-9",  minutes: 0 },
    { n: 10, title: "Bài 10 — Các cách đánh bóng",           video: "THAY-MA-VIDEO-10", minutes: 0 },
    { n: 11, title: "Bài 11 — Lỗi thường gặp và cách sửa",   video: "THAY-MA-VIDEO-11", minutes: 0 },
    { n: 12, title: "Bài 12 — Hoàn thiện và bảo quản",       video: "THAY-MA-VIDEO-12", minutes: 0 },
  ],
};

const LINK_MINUTES = 5;      // link ký sống 5 phút: đủ để trình phát mở video
const MIN_WATCH_SHARE = 0.6; // phải để trôi ít nhất 60% thời lượng bài mới được tính "xong"

/* ---------- 2. Tiện ích phản hồi ---------- */
export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const env = (k) => (Netlify.env.get(k) || "").trim();
const listEnv = (k) => env(k).toLowerCase().split(/[\s,;]+/).filter(Boolean);

/* ---------- 3. Xác minh đăng nhập Google (ID token, chữ ký RS256) ---------- */
let jwksCache = { keys: null, until: 0 };
async function googleKeys() {
  if (jwksCache.keys && Date.now() < jwksCache.until) return jwksCache.keys;
  const r = await fetch("https://www.googleapis.com/oauth2/v3/certs");
  if (!r.ok) throw new Error("jwks");
  const maxAge = Number((r.headers.get("cache-control") || "").match(/max-age=(\d+)/)?.[1] || 3600);
  jwksCache = { keys: (await r.json()).keys, until: Date.now() + maxAge * 1000 };
  return jwksCache.keys;
}
const b64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));

export async function verifyGoogle(req) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(new TextDecoder().decode(b64url(parts[0])));
    const payload = JSON.parse(new TextDecoder().decode(b64url(parts[1])));
    if (header.alg !== "RS256") return null;
    const jwk = (await googleKeys()).find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64url(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
    if (!ok) return null;
    const now = Math.floor(Date.now() / 1000);
    if (!["accounts.google.com", "https://accounts.google.com"].includes(payload.iss)) return null;
    if (payload.aud !== env("GOOGLE_CLIENT_ID")) return null;
    if (!payload.exp || payload.exp < now) return null;
    if (!payload.email || payload.email_verified !== true) return null;
    return { sub: payload.sub, email: String(payload.email).toLowerCase(), name: payload.name || "" };
  } catch {
    return null;
  }
}

/* ---------- 4. Quyền học ----------
   BUYER_EMAILS: email học viên đã mua (cách nhau bởi dấu phẩy hoặc xuống dòng)
   ADMIN_EMAILS: email quản trị, xem được mọi bài không cần theo thứ tự (để kiểm tra) */
export const isAdmin = (u) => listEnv("ADMIN_EMAILS").includes(u.email);
export const isBuyer = (u) => isAdmin(u) || listEnv("BUYER_EMAILS").includes(u.email);

/* ---------- 5. Tiến độ học, lưu trên máy chủ (Netlify Blobs) ---------- */
const store = () => getStore({ name: "tien-do-hoc", consistency: "strong" });
const progKey = (u) => `${COURSE.slug}/${u.sub}`;
export async function getProgress(u) {
  return (await store().get(progKey(u), { type: "json" })) || { done: [], started: {} };
}
export const saveProgress = (u, p) => store().setJSON(progKey(u), p);

export function unlocked(u, p, n) {
  if (isAdmin(u)) return true;
  return n === 1 || p.done.includes(n - 1);
}
export const lessonList = (u, p) =>
  COURSE.lessons.map((l) => ({ n: l.n, title: l.title, done: p.done.includes(l.n), unlocked: unlocked(u, p, l.n) }));
export const findLesson = (n) => COURSE.lessons.find((l) => l.n === Number(n));

/* ---------- 6. Ký link Cloudflare Stream ----------
   Máy chủ xin Cloudflare một token hết hạn sau LINK_MINUTES phút cho đúng video đó.
   Video phải bật requireSignedURLs (nút "Khóa tất cả video" trên trang, chỉ admin thấy). */
const cfApi = (path, body) =>
  fetch(`https://api.cloudflare.com/client/v4/accounts/${env("CF_ACCOUNT_ID")}/stream${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${env("CF_API_TOKEN")}`, "content-type": "application/json" },
    body: JSON.stringify(body || {}),
  }).then((r) => r.json());

export async function signedEmbed(videoId) {
  const expires = Math.floor(Date.now() / 1000) + LINK_MINUTES * 60;
  const d = await cfApi(`/${encodeURIComponent(videoId)}/token`, { exp: expires, downloadable: false });
  if (!d.success || !d.result?.token) throw new Error("cf_token: " + JSON.stringify(d.errors || []));
  const code = env("CF_CUSTOMER_CODE");
  return { url: `https://customer-${code}.cloudflarestream.com/${d.result.token}/iframe?preload=true`, expires };
}

// Bật "bắt buộc link có chữ ký" cho mọi video trong khóa: sau đó link công khai không xem được nữa.
export async function lockAllVideos() {
  const out = [];
  for (const l of COURSE.lessons) {
    const d = await cfApi(`/${encodeURIComponent(l.video)}`, { uid: l.video, requireSignedURLs: true });
    out.push({ n: l.n, ok: Boolean(d.success && d.result?.requireSignedURLs), error: d.errors?.[0]?.message });
  }
  return out;
}

export function watchedEnough(lesson, startedAt) {
  if (!lesson.minutes) return Boolean(startedAt);
  return Boolean(startedAt) && Date.now() - startedAt >= lesson.minutes * 60 * 1000 * MIN_WATCH_SHARE;
}

/* ---------- 7. Kiểm tra chung cho mọi yêu cầu ---------- */
export async function requireUser(req) {
  const u = await verifyGoogle(req);
  if (!u) return { error: json({ error: "signin" }, 401) };
  if (!isBuyer(u)) return { error: json({ error: "not_buyer", email: u.email }, 403) };
  return { u };
}
