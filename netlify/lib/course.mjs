// Khóa "Resin hoa khô Phổ Cập" – danh sách bài, kiểm tra quyền và ký link Cloudflare Stream.
// File này chỉ chạy trên máy chủ Netlify, học viên không tải được.
import { createSign, createPublicKey, createVerify, createHash } from "node:crypto";

// ---------------------------------------------------------------------------
// 1. DANH SÁCH BÀI HỌC
// Thay THAY-MA-VIDEO-... bằng "Video ID" (UID) của từng video trên Cloudflare Stream.
// minutes (không bắt buộc): độ dài bài, tính bằng phút. Khi có, máy chủ chỉ ghi
// "đã xong" khi học viên mở bài được ít nhất 60% thời lượng đó.
// ---------------------------------------------------------------------------
export const LESSONS = [
  { n: 1, title: "Bài 1 — Giới thiệu chung và lưu ý.", video: "4eac3e660661ea57d1a9c20ae2924816" },
  { n: 2, title: "Bài 2 — Chọn và Ướp hoa khô", video: "ffe9cdf6bcf2df3eb0b35c7f2136c8fe" },
  { n: 3, title: "Bài 3 — Giới thiệu vật liệu khuôn, khuôn chữ nhật", video: "2664d1d5fae71a4846cbb47cfd60dd6a" },
  { n: 4, title: "Bài 4 — Khuôn hình trái tim", video: "cd792ca33a0834c9f235d85a1e6c8f80" },
  { n: 5, title: "Bài 5 — Lý thuyết epoxy resin", video: "5f0a30b086755913e08dd5d3792ff928" },
  { n: 6, title: "Bài 6 — Cân, pha khuấy, hút bọt, đổ lớp lót keo", video: "f3abd726e2b73a973bf2f069893838c9" },
  { n: 7, title: "Bài 7 — Pha keo và sắp xếp bố cục, cách gắn hoa", video: "858f11e44b5becc939d76c0ce761c37d" },
  { n: 8, title: "Bài 8 — Tách khuôn sản phẩm", video: "b74025515368e7b7c64f9f986c2fb378" },
  { n: 9, title: "Bài 9 — Chà nhám trái tim", video: "0c5e2ab5eac7b51c576dcd16ef89497d" },
  { n: 10, title: "Bài 10 — Chà nhám và đánh bóng hình chữ nhật", video: "98962927933014e08503e048888569a4" },
  { n: 11, title: "Bài 11 — Phủ bóng khối trái tim", video: "a419da28e16b0be7a318fba9aa92251f" },
  { n: 12, title: "Bài 12 — Hoàn thành sản phẩm", video: "4534414fcf8a0e92d9c81398a438f7e0" },
];

export const LINK_TTL_SECONDS = 5 * 60; // link video hết hạn sau 5 phút
const MIN_WATCH_RATIO = 0.6;

// ---------------------------------------------------------------------------
// Tiện ích chung
// ---------------------------------------------------------------------------
export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const b64url = (buf) => Buffer.from(buf).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const b64urlJson = (obj) => b64url(JSON.stringify(obj));
const fromB64url = (s) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");

const emailList = (v) =>
  String(v || "")
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

export const env = (name) => (globalThis.Netlify?.env?.get?.(name) ?? process.env[name] ?? "").trim();

// ---------------------------------------------------------------------------
// 2. XÁC MINH ĐĂNG NHẬP GOOGLE (ID token, ký RS256 bằng khóa công khai của Google)
// ---------------------------------------------------------------------------
const GOOGLE_CERTS = "https://www.googleapis.com/oauth2/v3/certs";
let certCache = { keys: null, until: 0 };

async function googleKeys(fetchImpl = fetch) {
  if (certCache.keys && Date.now() < certCache.until) return certCache.keys;
  const res = await fetchImpl(GOOGLE_CERTS);
  if (!res.ok) throw new Error("Không tải được khóa của Google");
  const { keys } = await res.json();
  const m = /max-age=(\d+)/.exec(res.headers.get("cache-control") || "");
  certCache = { keys, until: Date.now() + (m ? Number(m[1]) * 1000 : 3600_000) };
  return keys;
}

export async function verifyGoogleToken(idToken, { clientId, fetchImpl, now = Date.now() } = {}) {
  if (!idToken || idToken.split(".").length !== 3) throw new AuthError("Thiếu vé đăng nhập");
  const [h, p, s] = idToken.split(".");
  let header, payload;
  try {
    header = JSON.parse(fromB64url(h).toString());
    payload = JSON.parse(fromB64url(p).toString());
  } catch {
    throw new AuthError("Vé đăng nhập hỏng");
  }
  if (header.alg !== "RS256") throw new AuthError("Sai thuật toán");
  const jwk = (await googleKeys(fetchImpl)).find((k) => k.kid === header.kid);
  if (!jwk) throw new AuthError("Không tìm thấy khóa ký");
  const ok = createVerify("RSA-SHA256").update(`${h}.${p}`).verify(createPublicKey({ key: jwk, format: "jwk" }), fromB64url(s));
  if (!ok) throw new AuthError("Chữ ký không hợp lệ");
  const sec = Math.floor(now / 1000);
  if (!["accounts.google.com", "https://accounts.google.com"].includes(payload.iss)) throw new AuthError("Sai nơi cấp");
  if (!clientId || payload.aud !== clientId) throw new AuthError("Sai Client ID");
  if (!payload.exp || payload.exp < sec - 30) throw new AuthError("Phiên đăng nhập đã hết hạn");
  if (!payload.email || payload.email_verified !== true) throw new AuthError("Email chưa xác minh");
  return { email: payload.email.toLowerCase(), name: payload.name || "" };
}

export class AuthError extends Error {}

// ---------------------------------------------------------------------------
// 3. QUYỀN HỌC VÀ TIẾN ĐỘ
// ---------------------------------------------------------------------------
export function roleOf(email, { buyers = env("BUYER_EMAILS"), admins = env("ADMIN_EMAILS") } = {}) {
  const e = String(email || "").toLowerCase();
  if (emailList(admins).includes(e)) return "admin";
  if (emailList(buyers).includes(e)) return "buyer";
  return null;
}

// Tiến độ lưu trong Netlify Blobs. Có thể truyền store giả khi chạy thử.
async function defaultStore() {
  if (globalThis.__hoaKhoTestStore) return globalThis.__hoaKhoTestStore; // chỉ dùng khi chạy thử trên máy
  const { getStore } = await import("@netlify/blobs");
  return getStore({ name: "hoa-kho-progress", consistency: "strong" });
}
const keyFor = (email) => createHash("sha256").update(email).digest("hex");

export async function loadProgress(email, store) {
  store ||= await defaultStore();
  const data = await store.get(keyFor(email), { type: "json" });
  return { done: [], opened: {}, ...(data || {}) };
}
export async function saveProgress(email, prog, store) {
  store ||= await defaultStore();
  await store.setJSON(keyFor(email), prog);
}

export const isUnlocked = (n, prog, role) => role === "admin" || n === 1 || prog.done.includes(n - 1);

export function lessonView(prog, role) {
  return LESSONS.map((l) => ({
    n: l.n,
    title: l.title,
    minutes: l.minutes || null,
    done: prog.done.includes(l.n),
    unlocked: isUnlocked(l.n, prog, role),
  }));
}

// Đánh dấu xong: phải mở khóa, đã từng lấy link, và (nếu có minutes) đã mở đủ lâu.
export function canComplete(lesson, prog, role, now = Date.now()) {
  if (!isUnlocked(lesson.n, prog, role)) return "Bài này chưa mở";
  const opened = prog.opened[lesson.n];
  if (!opened) return "Chưa mở video bài này";
  if (role !== "admin" && lesson.minutes && now - opened < lesson.minutes * 60_000 * MIN_WATCH_RATIO)
    return "Chưa xem đủ thời lượng";
  return null;
}

// Đọc vé Google từ header, trả về { email, role } hoặc ném lỗi có mã HTTP.
export async function authenticate(req, opts = {}) {
  const auth = req.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  let user;
  try {
    user = await verifyGoogleToken(token, { clientId: env("GOOGLE_CLIENT_ID"), ...opts });
  } catch (e) {
    if (e instanceof AuthError) throw Object.assign(new Error(e.message), { status: 401 });
    throw e;
  }
  const role = roleOf(user.email, opts);
  if (!role) throw Object.assign(new Error("Email này chưa có quyền học"), { status: 403, email: user.email });
  return { ...user, role };
}

// ---------------------------------------------------------------------------
// 4. KÝ LINK CLOUDFLARE STREAM (JWT RS256 bằng signing key của bạn)
// CF_STREAM_KEY_PEM: giá trị "pem" Cloudflare trả về (dạng base64) – hoặc PEM gốc.
// ---------------------------------------------------------------------------
export function loadSigningKey(raw = env("CF_STREAM_KEY_PEM")) {
  if (!raw) throw new Error("Chưa cài biến CF_STREAM_KEY_PEM");
  let pem = raw.replace(/\\n/g, "\n");
  if (!pem.includes("-----BEGIN")) pem = Buffer.from(pem.replace(/\s+/g, ""), "base64").toString("utf8");
  if (!pem.includes("PRIVATE KEY")) throw new Error("CF_STREAM_KEY_PEM không phải khóa riêng tư");
  return pem;
}

export function signStreamToken(videoId, { keyId = env("CF_STREAM_KEY_ID"), pem = loadSigningKey(), ttl = LINK_TTL_SECONDS, now = Date.now() } = {}) {
  if (!keyId) throw new Error("Chưa cài biến CF_STREAM_KEY_ID");
  const iat = Math.floor(now / 1000);
  const header = { alg: "RS256", kid: keyId };
  const payload = { sub: videoId, kid: keyId, exp: iat + ttl };
  const unsigned = `${b64urlJson(header)}.${b64urlJson(payload)}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(pem);
  return `${unsigned}.${b64url(signature)}`;
}

export function streamIframeUrl(token, code = env("CF_STREAM_CUSTOMER_CODE")) {
  const c = code.replace(/^https?:\/\//, "").replace(/^customer-/, "").replace(/\.cloudflarestream\.com.*$/, "");
  if (!c) throw new Error("Chưa cài biến CF_STREAM_CUSTOMER_CODE");
  return `https://customer-${c}.cloudflarestream.com/${token}/iframe`;
}

export const findLesson = (n) => LESSONS.find((l) => l.n === Number(n));
