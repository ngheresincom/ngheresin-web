// Đăng nhập bằng email, đăng ký khóa học, chuyển khoản và kích hoạt.
// Dùng chung với netlify/lib/course.mjs (danh sách bài, tiến độ, ký link video) – file đó giữ nguyên.
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { json, env, verifyGoogleToken, AuthError } from "./course.mjs";
import { vietQrPayload, qrSvg, bankName, BANKS } from "./vietqr.mjs";

export { json, env };

// ---------------------------------------------------------------------------
// Kho dữ liệu (Netlify Blobs). Tiến độ học vẫn ở kho "hoa-kho-progress" như cũ.
// ---------------------------------------------------------------------------
export async function dataStore() {
  if (globalThis.__hoaKhoTestData) return globalThis.__hoaKhoTestData; // chỉ dùng khi chạy thử trên máy
  const { getStore } = await import("@netlify/blobs");
  return getStore({ name: "hoa-kho-data", consistency: "strong" });
}
export const hashEmail = (email) => createHash("sha256").update(String(email).toLowerCase()).digest("hex");
const userKey = (email) => `user/${hashEmail(email)}`;

export const emailList = (v) =>
  String(v || "")
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
export const isEmail = (e) => typeof e === "string" && e.length <= 254 && /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i.test(e);
const b64url = (buf) => Buffer.from(buf).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const fromB64url = (s) => Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");
const safeEq = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};
export const httpError = (status, message, extra = {}) => Object.assign(new Error(message), { status, ...extra });
export const fail = (e) => json({ error: e.message, ...(e.extra || {}) }, e.status || 500);

// ---------------------------------------------------------------------------
// 1. PHIÊN ĐĂNG NHẬP RIÊNG CỦA WEBSITE (30 ngày)
// Khóa ký phiên tự tạo lần đầu và cất trong Netlify Blobs (không cần cài thêm biến).
// ---------------------------------------------------------------------------
export const SESSION_DAYS = 30;
let secretCache = null;

async function sessionSecret(fresh = false) {
  const fromEnv = env("SESSION_SECRET");
  if (fromEnv) return fromEnv;
  if (secretCache && !fresh) return secretCache;
  const store = await dataStore();
  let rec = await store.get("secret", { type: "json" });
  if (!rec?.value) {
    await store.setJSON("secret", { value: randomBytes(32).toString("hex"), createdAt: Date.now() });
    rec = await store.get("secret", { type: "json" }); // đọc lại để mọi máy chủ dùng cùng một khóa
  }
  secretCache = rec.value;
  return secretCache;
}

export async function makeSession(email, { now = Date.now() } = {}) {
  const body = b64url(JSON.stringify({ e: email.toLowerCase(), x: Math.floor(now / 1000) + SESSION_DAYS * 86400 }));
  const sig = b64url(createHmac("sha256", await sessionSecret()).update(body).digest());
  return `${body}.${sig}`;
}

export async function readSession(token, { now = Date.now() } = {}) {
  const [body, sig] = String(token || "").split(".");
  if (!body || !sig) throw httpError(401, "Bạn chưa đăng nhập");
  const check = async (fresh) => safeEq(b64url(createHmac("sha256", await sessionSecret(fresh)).update(body).digest()), sig);
  if (!(await check(false)) && !(await check(true))) throw httpError(401, "Phiên đăng nhập không hợp lệ");
  let data;
  try {
    data = JSON.parse(fromB64url(body).toString());
  } catch {
    throw httpError(401, "Phiên đăng nhập hỏng");
  }
  if (!data.e || !data.x || data.x < Math.floor(now / 1000)) throw httpError(401, "Phiên đăng nhập đã hết hạn");
  return data.e;
}

// ---------------------------------------------------------------------------
// 2. QUYỀN HỌC
// admin: email trong ADMIN_EMAILS. buyer: email trong BUYER_EMAILS (cách cũ, vẫn dùng được)
// hoặc đã được kích hoạt sau khi chuyển khoản. null: đã đăng nhập nhưng chưa mua.
// ---------------------------------------------------------------------------
export const adminEmails = () => emailList(env("ADMIN_EMAILS"));
export const legacyBuyers = () => emailList(env("BUYER_EMAILS"));

export async function getUser(email, store) {
  store ||= await dataStore();
  return (await store.get(userKey(email), { type: "json" })) || { email, enrolled: false, order: null };
}
export async function saveUser(user, store) {
  store ||= await dataStore();
  await store.setJSON(userKey(user.email), user);
}

export async function roleOf(email, store) {
  const e = String(email || "").toLowerCase();
  if (adminEmails().includes(e)) return "admin";
  if (legacyBuyers().includes(e)) return "buyer";
  const u = await getUser(e, store);
  return u.enrolled ? "buyer" : null;
}

// Đọc phiên từ header Authorization. Trả về { email, role } (role có thể null).
export async function authenticate(req) {
  const auth = req.headers.get("authorization") || "";
  const email = await readSession(auth.startsWith("Bearer ") ? auth.slice(7) : "");
  return { email, role: await roleOf(email) };
}
export async function requireLearner(req) {
  const user = await authenticate(req);
  if (!user.role) throw httpError(403, "Email này chưa đăng ký khóa học", { extra: { email: user.email } });
  return user;
}
export async function requireAdmin(req) {
  const user = await authenticate(req);
  if (user.role !== "admin") throw httpError(403, "Chỉ quản trị viên mới vào được trang này", { extra: { email: user.email } });
  return user;
}

// ---------------------------------------------------------------------------
// 3. GỬI EMAIL (Resend). Không cài RESEND_API_KEY thì tắt đăng nhập bằng mã email.
// ---------------------------------------------------------------------------
export const mailEnabled = () => Boolean(env("RESEND_API_KEY") && env("MAIL_FROM"));

export async function sendMail({ to, subject, text, html }, fetchImpl = fetch) {
  if (!mailEnabled()) return false;
  const res = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env("RESEND_API_KEY")}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env("MAIL_FROM"), to: Array.isArray(to) ? to : [to], subject, text, html }),
  });
  if (!res.ok) {
    console.error("Resend lỗi", res.status, await res.text().catch(() => ""));
    return false;
  }
  return true;
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const mailHtml = (lines) =>
  `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#222">${lines.map((l) => `<p>${l}</p>`).join("")}<p style="color:#888">Nghề Resin · ngheresin.com</p></div>`;

// ---------------------------------------------------------------------------
// 4. ĐĂNG NHẬP BẰNG MÃ GỬI QUA EMAIL (6 số, hết hạn sau 10 phút, sai 5 lần thì phải xin mã mới)
// ---------------------------------------------------------------------------
const CODE_TTL = 10 * 60_000, CODE_GAP = 60_000, CODE_TRIES = 5, DAILY_MAIL_CAP = 90;
const codeHash = (code, secret) => createHmac("sha256", secret).update(String(code)).digest("hex");

export async function sendLoginCode(email, { now = Date.now(), fetchImpl } = {}) {
  if (!mailEnabled()) throw httpError(400, "Trang chưa bật đăng nhập bằng mã email. Bạn dùng nút Google nhé.");
  email = String(email || "").trim().toLowerCase();
  if (!isEmail(email)) throw httpError(400, "Email chưa đúng");
  const store = await dataStore();
  const key = `code/${hashEmail(email)}`;
  const old = await store.get(key, { type: "json" });
  if (old && now - old.sentAt < CODE_GAP) throw httpError(429, "Mã vừa được gửi. Đợi 1 phút rồi xin mã mới.");
  const day = new Date(now + 7 * 3600_000).toISOString().slice(0, 10);
  const counter = (await store.get(`daily/${day}`, { type: "json" })) || { n: 0 };
  if (counter.n >= DAILY_MAIL_CAP) throw httpError(429, "Hôm nay đã gửi nhiều mã. Bạn dùng nút Google, hoặc thử lại ngày mai.");
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await store.setJSON(key, { h: codeHash(code, await sessionSecret()), sentAt: now, exp: now + CODE_TTL, tries: 0 });
  await store.setJSON(`daily/${day}`, { n: counter.n + 1 });
  const ok = await sendMail(
    {
      to: email,
      subject: `Mã đăng nhập Nghề Resin: ${code}`,
      text: `Mã đăng nhập khóa học của bạn là ${code}. Mã dùng được trong 10 phút. Nếu bạn không yêu cầu, hãy bỏ qua email này.`,
      html: mailHtml([`Mã đăng nhập khóa học của bạn là:`, `<b style="font-size:26px;letter-spacing:4px">${code}</b>`, `Mã dùng được trong 10 phút. Nếu bạn không yêu cầu, hãy bỏ qua email này.`]),
    },
    fetchImpl,
  );
  if (!ok) throw httpError(502, "Chưa gửi được email. Thử lại sau ít phút hoặc dùng nút Google.");
  return true;
}

export async function checkLoginCode(email, code, { now = Date.now() } = {}) {
  email = String(email || "").trim().toLowerCase();
  const store = await dataStore();
  const key = `code/${hashEmail(email)}`;
  const rec = await store.get(key, { type: "json" });
  if (!rec || now > rec.exp) throw httpError(400, "Mã đã hết hạn. Bấm gửi lại mã.");
  if (rec.tries >= CODE_TRIES) throw httpError(400, "Nhập sai quá nhiều lần. Bấm gửi lại mã.");
  if (!safeEq(codeHash(String(code || "").replace(/\D/g, ""), await sessionSecret()), rec.h)) {
    await store.setJSON(key, { ...rec, tries: rec.tries + 1 });
    throw httpError(400, "Mã chưa đúng");
  }
  await store.delete(key);
  return email;
}

export async function loginWithGoogle(idToken) {
  try {
    const u = await verifyGoogleToken(idToken, { clientId: env("GOOGLE_CLIENT_ID") });
    return u.email;
  } catch (e) {
    if (e instanceof AuthError) throw httpError(401, e.message);
    throw e;
  }
}

// ---------------------------------------------------------------------------
// 5. CÀI ĐẶT THANH TOÁN (sửa trên trang quản trị, không cần sửa code)
// ---------------------------------------------------------------------------
export async function getSettings(store) {
  store ||= await dataStore();
  return { price: 0, bankBin: "", accountNo: "", accountName: "", ...((await store.get("settings", { type: "json" })) || {}) };
}
export const settingsReady = (s) => s.price > 0 && /^\d{6}$/.test(s.bankBin) && s.accountNo && s.accountName;

export async function saveSettings(input, store) {
  store ||= await dataStore();
  const price = Math.round(Number(String(input.price ?? "").replace(/[^\d]/g, "")));
  const bankBin = String(input.bankBin || "");
  const accountNo = String(input.accountNo || "").replace(/\s+/g, "");
  const accountName = String(input.accountName || "").trim().toUpperCase().slice(0, 60);
  if (!(price >= 1000)) throw httpError(400, "Giá khóa học chưa đúng");
  if (!BANKS.some((b) => b[0] === bankBin)) throw httpError(400, "Chọn ngân hàng");
  if (!/^[0-9A-Za-z]{4,19}$/.test(accountNo)) throw httpError(400, "Số tài khoản chưa đúng");
  if (!accountName) throw httpError(400, "Điền tên chủ tài khoản");
  const s = { price, bankBin, accountNo, accountName, updatedAt: Date.now() };
  await store.setJSON("settings", s);
  return s;
}

// ---------------------------------------------------------------------------
// 6. ĐƠN ĐĂNG KÝ VÀ CHUYỂN KHOẢN
// Mỗi học viên có một mã đơn (ví dụ HK7KX3QM) để ghi vào nội dung chuyển khoản.
// ---------------------------------------------------------------------------
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ORDER_RE = /HK[A-HJ-NP-Z2-9]{6}/;
const newOrderCode = () => "HK" + Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)]).join("");

export async function getOrder(code, store) {
  store ||= await dataStore();
  return code ? await store.get(`order/${code}`, { type: "json" }) : null;
}
const saveOrder = async (o, store) => (store || (await dataStore())).setJSON(`order/${o.code}`, o);

// Thông tin chuyển khoản kèm mã QR cho một đơn.
export async function paymentInfo(order, settings) {
  if (!order || !settingsReady(settings)) return null;
  const payload = vietQrPayload({ bin: settings.bankBin, account: settings.accountNo, amount: order.amount, info: order.code });
  return {
    code: order.code,
    amount: order.amount,
    bank: bankName(settings.bankBin),
    accountNo: settings.accountNo,
    accountName: settings.accountName,
    qr: await qrSvg(payload),
  };
}

// Tạo đơn (hoặc trả lại đơn đang có) cho học viên.
export async function openOrder(email, { now = Date.now() } = {}) {
  const store = await dataStore();
  const settings = await getSettings(store);
  if (!settingsReady(settings)) throw httpError(503, "Xưởng chưa cài giá và tài khoản nhận tiền. Bạn nhắn Zalo cho xưởng nhé.");
  const user = await getUser(email, store);
  let order = await getOrder(user.order, store);
  if (!order || order.status === "cancelled") {
    let code;
    do code = newOrderCode();
    while (await getOrder(code, store));
    order = { code, email, amount: settings.price, status: "pending", createdAt: now };
    await saveOrder(order, store);
    await saveUser({ ...user, email, order: code }, store);
  } else if (order.status !== "paid" && order.amount !== settings.price) {
    order = { ...order, amount: settings.price }; // xưởng đổi giá trước khi học viên chuyển
    await saveOrder(order, store);
  }
  return { order, pay: await paymentInfo(order, settings) };
}

// Học viên bấm "Tôi đã chuyển khoản": báo cho xưởng.
export async function reportPaid(email, { now = Date.now(), fetchImpl } = {}) {
  const store = await dataStore();
  const user = await getUser(email, store);
  const order = await getOrder(user.order, store);
  if (!order || order.status === "cancelled") throw httpError(400, "Bạn chưa có đơn đăng ký");
  if (order.status === "pending") {
    order.status = "reported";
    order.reportedAt = now;
    await saveOrder(order, store);
    const admins = adminEmails();
    if (admins.length)
      await sendMail(
        {
          to: admins,
          subject: `Học viên báo đã chuyển khoản: ${order.code}`,
          text: `${email} báo đã chuyển ${order.amount.toLocaleString("vi-VN")}đ, nội dung ${order.code}. Kiểm tra tài khoản rồi kích hoạt ở trang quản trị: /quan-tri.html`,
          html: mailHtml([`<b>${esc(email)}</b> báo đã chuyển <b>${order.amount.toLocaleString("vi-VN")}đ</b>, nội dung <b>${order.code}</b>.`, `Kiểm tra tài khoản ngân hàng rồi bấm Kích hoạt ở trang quản trị (ngheresin.com/quan-tri.html).`]),
        },
        fetchImpl,
      ).catch(() => false);
  }
  return order;
}

// Mở khóa học cho một email. via: "admin" | "sepay" | "manual".
export async function activate(email, { via = "admin", orderCode = null, now = Date.now(), fetchImpl } = {}) {
  email = String(email || "").trim().toLowerCase();
  if (!isEmail(email)) throw httpError(400, "Email chưa đúng");
  const store = await dataStore();
  const user = await getUser(email, store);
  const code = orderCode || user.order;
  const order = await getOrder(code, store);
  if (order && order.email === email && order.status !== "paid") {
    order.status = "paid";
    order.paidAt = now;
    order.via = via;
    await saveOrder(order, store);
  }
  const wasEnrolled = user.enrolled;
  await saveUser({ ...user, email, enrolled: true, enrolledAt: user.enrolledAt || now, via, order: user.order || code || null }, store);
  if (!wasEnrolled)
    await sendMail(
      {
        to: email,
        subject: "Khóa Resin hoa khô của bạn đã mở",
        text: "Xưởng đã nhận tiền và mở khóa học cho bạn. Vào ngheresin.com/khoa-hoa-kho.html, đăng nhập bằng email này để bắt đầu học.",
        html: mailHtml(["Xưởng đã nhận tiền và mở khóa học cho bạn.", `Vào <a href="https://ngheresin.com/khoa-hoa-kho.html">ngheresin.com/khoa-hoa-kho.html</a>, đăng nhập bằng email này để bắt đầu học.`]),
      },
      fetchImpl,
    ).catch(() => false);
  return { email, enrolled: true };
}

export async function revoke(email) {
  const store = await dataStore();
  const user = await getUser(email, store);
  await saveUser({ ...user, enrolled: false, revokedAt: Date.now() }, store);
}

export async function cancelOrder(code) {
  const store = await dataStore();
  const order = await getOrder(code, store);
  if (!order) throw httpError(404, "Không có đơn này");
  if (order.status === "paid") throw httpError(400, "Đơn đã kích hoạt. Muốn khóa lại thì bấm Thu hồi ở danh sách học viên.");
  await saveOrder({ ...order, status: "cancelled", cancelledAt: Date.now() }, store);
}

// ---------------------------------------------------------------------------
// 7. TỰ ĐỘNG KÍCH HOẠT QUA SEPAY (không bắt buộc)
// SePay gửi thông báo mỗi khi tài khoản có tiền vào. Khớp mã đơn + đủ tiền thì mở khóa.
// ---------------------------------------------------------------------------
export const sepayEnabled = () => Boolean(env("SEPAY_API_KEY"));

export async function handleSepay(req, { now = Date.now(), fetchImpl } = {}) {
  const key = env("SEPAY_API_KEY");
  if (!key) return json({ success: false, error: "Chưa bật SePay" }, 404);
  const auth = (req.headers.get("authorization") || "").trim();
  if (!safeEq(auth.replace(/^apikey\s+/i, ""), key) || !/^apikey\s/i.test(auth)) return json({ success: false }, 401);
  const tx = await req.json().catch(() => null);
  if (!tx || tx.id == null) return json({ success: false, error: "Dữ liệu trống" }, 400);
  if (tx.transferType !== "in") return json({ success: true });
  const store = await dataStore();
  const txKey = `txn/${String(tx.id).replace(/[^\w-]/g, "")}`;
  if (await store.get(txKey, { type: "json" })) return json({ success: true }); // đã xử lý rồi
  const text = `${tx.code || ""} ${tx.content || ""} ${tx.description || ""}`.toUpperCase().replace(/[^A-Z0-9]/g, " ");
  const m = text.match(ORDER_RE) || text.replace(/\s+/g, "").match(ORDER_RE);
  const amount = Number(tx.transferAmount) || 0;
  const order = m ? await getOrder(m[0], store) : null;
  let result = "unmatched";
  if (order && order.status === "paid") result = "duplicate";
  else if (order && order.status === "cancelled") result = "cancelled-order";
  else if (order) {
    const received = (order.received || 0) + amount; // cộng dồn nếu học viên chuyển làm nhiều lần
    if (received >= order.amount) {
      await saveOrder({ ...order, received }, store);
      await activate(order.email, { via: "sepay", orderCode: order.code, now, fetchImpl });
      result = "activated";
    } else {
      await saveOrder({ ...order, received }, store);
      result = "underpaid";
    }
  }
  await store.setJSON(txKey, {
    id: tx.id,
    at: now,
    when: tx.transactionDate || "",
    amount,
    content: String(tx.content || "").slice(0, 160),
    code: order?.code || null,
    email: order?.email || null,
    result,
  });
  return json({ success: true });
}

// ---------------------------------------------------------------------------
// 8. DỮ LIỆU CHO TRANG QUẢN TRỊ
// ---------------------------------------------------------------------------
async function listJSON(store, prefix) {
  const { blobs } = await store.list({ prefix });
  const out = await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })));
  return out.filter(Boolean);
}

export async function adminOverview() {
  const store = await dataStore();
  const [settings, users, orders, txns] = await Promise.all([getSettings(store), listJSON(store, "user/"), listJSON(store, "order/"), listJSON(store, "txn/")]);
  const enrolled = users.filter((u) => u.enrolled).sort((a, b) => (b.enrolledAt || 0) - (a.enrolledAt || 0));
  const waiting = orders
    .filter((o) => o.status === "pending" || o.status === "reported")
    .sort((a, b) => (a.status === b.status ? (b.reportedAt || b.createdAt) - (a.reportedAt || a.createdAt) : a.status === "reported" ? -1 : 1));
  const paidCodes = new Set(orders.filter((o) => o.status === "paid").map((o) => o.code));
  const unmatched = txns
    .filter((t) => t.result !== "activated" && t.result !== "duplicate" && !(t.code && paidCodes.has(t.code)))
    .sort((a, b) => b.at - a.at)
    .slice(0, 30);
  const sample = settingsReady(settings) ? await paymentInfo({ code: "HKMAUTHU", amount: settings.price }, settings) : null;
  return {
    settings,
    banks: BANKS,
    sample,
    waiting,
    enrolled: enrolled.map((u) => ({ email: u.email, enrolledAt: u.enrolledAt, via: u.via, order: u.order })),
    legacy: legacyBuyers(),
    admins: adminEmails(),
    unmatched,
    sepay: sepayEnabled(),
    mail: mailEnabled(),
  };
}
