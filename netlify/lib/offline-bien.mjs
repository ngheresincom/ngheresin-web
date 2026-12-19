// Đăng ký giữ chỗ khóa OFFLINE "Biển Epoxy resin – Chuyên sâu" (3–7/1/2027, tại xưởng; dời từ 27–31/12/2026 ngày 19/12).
// Không cần đăng nhập: học viên điền form, nhận mã cọc + mã QR chuyển khoản 3.000.000đ.
// Xưởng xem danh sách và xác nhận cọc ở trang quan-tri-offline.html.
// File này chỉ đọc các file sẵn có (dang-ky.mjs, vietqr.mjs), không sửa gì của khóa online.
import { randomBytes, randomInt, createHash, timingSafeEqual } from "node:crypto";
import { json, fail, httpError, isEmail, sendMail, adminEmails, requireAdmin, getSettings, settingsReady, HOA_KHO } from "./dang-ky.mjs";
import { vietQrPayload, qrSvg, bankName } from "./vietqr.mjs";

// ---- Thông tin khóa. Mở khóa mới: đổi ngày, hạn đăng ký, và đổi "store" sang tên kho mới. ----
export const KHOA = {
  name: "Khóa học Biển Epoxy resin – Chuyên sâu",
  dates: "3–7/1/2027",
  seats: 5, // tối đa 5 học viên
  fee: 12_000_000, // học phí
  deposit: 3_000_000, // cọc giữ chỗ mỗi người
  closesAt: Date.parse("2027-01-01T23:59:59+07:00"), // hạn đăng ký: trước khóa học ít nhất 2 ngày
  store: "offline-bien-2612", // giữ tên kho cũ để không mất các đăng ký đã có
  prefix: "OB",
};

const DAILY_CAP = 40; // chặn gửi form hàng loạt

export async function offlineStore() {
  if (globalThis.__offlineTestStore) return globalThis.__offlineTestStore; // chỉ dùng khi chạy thử trên máy
  const { getStore } = await import("@netlify/blobs");
  return getStore({ name: KHOA.store, consistency: "strong" });
}

const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => KHOA.prefix + Array.from({ length: 6 }, () => ALPHA[randomInt(0, ALPHA.length)]).join("");
const sha = (s) => createHash("sha256").update(String(s)).digest("hex");
const clean = (s, max) => String(s ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const cleanNote = (s, max) => String(s ?? "").replace(/[\u0000-\u0009\u000b-\u001f\u007f<>]/g, " ").trim().slice(0, max);
const money = (n) => Number(n).toLocaleString("vi-VN") + "đ";
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const mailHtml = (lines) =>
  `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#222">${lines.map((l) => `<p>${l}</p>`).join("")}<p style="color:#888">Nghề Resin · ngheresin.com</p></div>`;
const vnTime = (t) => new Date(t + 7 * 3600_000).toISOString().slice(0, 16).replace("T", " ");

// Số điện thoại Việt Nam: chấp nhận 0xxx, +84xxx, có dấu cách/chấm. Trả về dạng 0xxxxxxxxx.
export function normPhone(p) {
  let d = String(p || "").replace(/[\s.\-()]/g, "");
  if (d.startsWith("+84")) d = "0" + d.slice(3);
  else if (d.startsWith("84") && d.length === 11) d = "0" + d.slice(2);
  return /^0\d{9,10}$/.test(d) ? d : "";
}

async function listAll(store) {
  const { blobs } = await store.list({ prefix: "dk/" });
  const out = await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })));
  return out.filter(Boolean).sort((a, b) => a.createdAt - b.createdAt);
}

export async function seatInfo(store, now = Date.now()) {
  store ||= await offlineStore();
  const all = await listAll(store);
  const confirmed = all.filter((r) => r.status === "confirmed").length;
  const left = Math.max(0, KHOA.seats - confirmed);
  return { seats: KHOA.seats, confirmed, left, fee: KHOA.fee, deposit: KHOA.deposit, closesAt: KHOA.closesAt, open: now <= KHOA.closesAt && left > 0 };
}

// Tài khoản nhận cọc: dùng tài khoản nhận tiền đã cài cho khóa Hoa khô ở quan-tri.html.
async function bankSettings() {
  let s;
  try {
    s = await getSettings(undefined, HOA_KHO);
  } catch {
    return null;
  }
  s = { ...s, price: s.price || 1 };
  return settingsReady(s) ? s : null;
}
// Hiện trên trang trước khi điền form (ngân hàng, số tài khoản, tên, số tiền cọc).
export async function bankPublic() {
  const s = await bankSettings();
  return s ? { bank: bankName(s.bankBin), accountNo: s.accountNo, accountName: s.accountName, amount: KHOA.deposit } : null;
}
// Nội dung chuyển khoản: tên và số điện thoại của học viên, bỏ dấu để ngân hàng nào cũng nhận.
export function transferMemo(reg) {
  const phone = String(reg.phone || "").replace(/\D/g, "");
  const name = String(reg.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const room = Math.max(0, 50 - phone.length - 1);
  return [name.slice(0, room).trim(), phone].filter(Boolean).join(" ") || reg.code;
}
// Thông tin chuyển khoản cọc kèm mã QR cho một đăng ký.
export async function depositInfo(reg) {
  const s = await bankSettings();
  if (!s) return null;
  const memo = transferMemo(reg);
  const payload = vietQrPayload({ bin: s.bankBin, account: s.accountNo, amount: KHOA.deposit, info: memo });
  return { code: reg.code, memo, amount: KHOA.deposit, bank: bankName(s.bankBin), accountNo: s.accountNo, accountName: s.accountName, qr: await qrSvg(payload) };
}

const publicReg = (r) => ({ code: r.code, status: r.status, name: r.name });

// Học viên gửi form.
export async function register(input, { now = Date.now(), fetchImpl } = {}) {
  if (input.website) throw httpError(400, "Không gửi được form"); // ô bẫy chống máy gửi tự động
  const name = clean(input.name, 80);
  const phone = normPhone(input.phone);
  const email = clean(input.email, 254).toLowerCase();
  const from = clean(input.from, 80);
  const note = cleanNote(input.note, 600);
  if (name.length < 2) throw httpError(400, "Bạn điền họ tên giúp xưởng nhé");
  if (!phone) throw httpError(400, "Số điện thoại chưa đúng (ví dụ 0912 345 678)");
  if (email && !isEmail(email)) throw httpError(400, "Email chưa đúng, hoặc bạn để trống ô email");
  if (!input.agree) throw httpError(400, "Bạn đánh dấu ô xác nhận yêu cầu tham gia giúp xưởng nhé");
  if (now > KHOA.closesAt) throw httpError(410, "Khóa này đã hết hạn đăng ký. Bạn nhắn Zalo cho xưởng để hỏi khóa sau nhé.");

  const store = await offlineStore();
  const all = await listAll(store);
  const confirmed = all.filter((r) => r.status === "confirmed").length;
  if (confirmed >= KHOA.seats) throw httpError(409, "Khóa này đã đủ 5 học viên. Bạn nhắn Zalo cho xưởng để vào danh sách chờ hoặc hỏi khóa sau nhé.");

  // Cùng số điện thoại đăng ký lại: trả về đơn cũ (cập nhật thông tin mới điền).
  const same = all.find((r) => r.phone === phone && r.status !== "cancelled");
  const token = randomBytes(18).toString("base64url");
  let reg;
  if (same) {
    // Giữ thông tin đã điền lần đầu (tránh người khác biết số điện thoại sửa đơn của bạn); chỉ bổ sung ô còn trống.
    reg = { ...same, email: same.email || email, from: same.from || from, note: same.note || note, pickup: same.pickup || Boolean(input.pickup), stay: same.stay || Boolean(input.stay), tokenHash: sha(token), updatedAt: now };
  } else {
    const day = vnTime(now).slice(0, 10);
    if (all.filter((r) => vnTime(r.createdAt).slice(0, 10) === day).length >= DAILY_CAP)
      throw httpError(429, "Hôm nay form đã nhận quá nhiều lượt. Bạn nhắn Zalo cho xưởng nhé.");
    let code;
    do code = newCode();
    while (await store.get(`dk/${code}`, { type: "json" }));
    reg = { code, name, phone, email, from, pickup: Boolean(input.pickup), stay: Boolean(input.stay), note, status: "new", tokenHash: sha(token), createdAt: now };
  }
  await store.setJSON(`dk/${reg.code}`, reg);
  const pay = await depositInfo(reg);

  const lines = [
    `<b>${same ? "Cập nhật đăng ký" : "Đăng ký mới"}</b> – ${esc(KHOA.name)} (${KHOA.dates})`,
    `Họ tên: <b>${esc(reg.name)}</b><br>Điện thoại: <b>${esc(reg.phone)}</b><br>Email: ${esc(reg.email || "(không điền)")}<br>Đi từ: ${esc(reg.from || "(không điền)")}`,
    `Cần xe đón sân bay Huế: ${reg.pickup ? "Có" : "Không"}<br>Cần hỗ trợ chỗ ở: ${reg.stay ? "Có" : "Không"}`,
    reg.note ? `Ghi chú: ${esc(reg.note)}` : "",
    `Mã cọc: <b>${reg.code}</b> (${money(KHOA.deposit)}). Gọi lại xác nhận trong 5 phút như trang đã hứa.`,
    `Danh sách: https://ngheresin.com/quan-tri-offline.html`,
  ].filter(Boolean);
  const admins = adminEmails();
  if (admins.length) await sendMail({ to: admins, subject: `Đăng ký khóa Biển offline: ${reg.name} – ${reg.phone}`, html: mailHtml(lines), text: lines.join("\n").replace(/<[^>]+>/g, "") }, fetchImpl).catch(() => false);
  if (reg.email) {
    const s = [
      `Chào ${esc(reg.name)},`,
      `Nghề Resin đã nhận đăng ký của bạn cho <b>${esc(KHOA.name)}</b> (${KHOA.dates}, tại xưởng Nghề Resin, xã Hải Lăng, Quảng Trị). Xưởng sẽ gọi lại số ${esc(reg.phone)} để xác nhận.`,
      pay
        ? `Để chốt chỗ, bạn chuyển khoản cọc <b>${money(KHOA.deposit)}</b>:<br>Ngân hàng: ${esc(pay.bank)}<br>Số tài khoản: ${esc(pay.accountNo)}<br>Chủ tài khoản: ${esc(pay.accountName)}<br>Nội dung: <b>${esc(pay.memo || reg.code)}</b> (tên và số điện thoại của bạn)`
        : `Xưởng sẽ gửi thông tin chuyển khoản cọc ${money(KHOA.deposit)} khi gọi lại cho bạn.`,
      `Hạn đăng ký: trước khóa học ít nhất 2 ngày.`,
    ];
    await sendMail({ to: reg.email, subject: `Nghề Resin đã nhận đăng ký khóa Biển offline (${reg.code})`, html: mailHtml(s), text: s.join("\n").replace(/<br>/g, "\n").replace(/<[^>]+>/g, "") }, fetchImpl).catch(() => false);
  }
  return { reg: publicReg(reg), token, pay };
}

// Học viên bấm "Tôi đã chuyển khoản cọc".
export async function reportPaid({ code, token }, { now = Date.now(), fetchImpl } = {}) {
  const store = await offlineStore();
  const reg = /^OB[A-Z0-9]{6}$/.test(String(code || "")) ? await store.get(`dk/${code}`, { type: "json" }) : null;
  const a = Buffer.from(sha(token || "")), b = Buffer.from(reg?.tokenHash || "x".repeat(64));
  if (!reg || a.length !== b.length || !timingSafeEqual(a, b)) throw httpError(404, "Không tìm thấy đăng ký. Bạn nhắn Zalo cho xưởng nhé.");
  if (reg.status === "new") {
    reg.status = "paid";
    reg.paidAt = now;
    await store.setJSON(`dk/${reg.code}`, reg);
    const admins = adminEmails();
    const l = [`<b>${esc(reg.name)}</b> (${esc(reg.phone)}) báo đã chuyển cọc ${money(KHOA.deposit)}, mã <b>${reg.code}</b>.`, `Kiểm tra tài khoản rồi bấm "Đã nhận cọc" ở https://ngheresin.com/quan-tri-offline.html`];
    if (admins.length) await sendMail({ to: admins, subject: `Báo đã cọc khóa Biển offline: ${reg.name} (${reg.code})`, html: mailHtml(l), text: l.join("\n").replace(/<[^>]+>/g, "") }, fetchImpl).catch(() => false);
  }
  return publicReg(reg);
}

// Xem lại đơn đã đăng ký trên cùng máy (trang lưu mã + khóa bí mật).
export async function lookup({ code, token }) {
  const store = await offlineStore();
  const reg = /^OB[A-Z0-9]{6}$/.test(String(code || "")) ? await store.get(`dk/${code}`, { type: "json" }) : null;
  const a = Buffer.from(sha(token || "")), b = Buffer.from(reg?.tokenHash || "x".repeat(64));
  if (!reg || a.length !== b.length || !timingSafeEqual(a, b)) throw httpError(404, "Không tìm thấy đăng ký");
  return { reg: publicReg(reg), pay: reg.status === "cancelled" ? null : await depositInfo(reg) };
}

// Trang quản trị.
export async function adminList(store) {
  store ||= await offlineStore();
  const all = await listAll(store);
  return {
    khoa: { name: KHOA.name, dates: KHOA.dates, seats: KHOA.seats, deposit: KHOA.deposit, closesAt: KHOA.closesAt },
    ...(await seatInfo(store)),
    list: all.map(({ tokenHash, ...r }) => r),
  };
}
export async function adminSet(code, status, { now = Date.now() } = {}) {
  if (!["new", "confirmed", "cancelled"].includes(status)) throw httpError(400, "Không rõ thao tác");
  const store = await offlineStore();
  const reg = await store.get(`dk/${code}`, { type: "json" });
  if (!reg) throw httpError(404, "Không tìm thấy đăng ký");
  if (status === "confirmed" && reg.status !== "confirmed") {
    const confirmed = (await listAll(store)).filter((r) => r.status === "confirmed").length;
    if (confirmed >= KHOA.seats) throw httpError(409, `Đã đủ ${KHOA.seats} học viên đã cọc`);
  }
  await store.setJSON(`dk/${code}`, { ...reg, status, [`${status}At`]: now });
  return adminList(store);
}

// Hàm máy chủ /api/dang-ky-offline
export async function handle(req) {
  try {
    const url = new URL(req.url);
    if (req.method === "GET") {
      if (url.searchParams.get("list")) {
        await requireAdmin(req);
        return json(await adminList());
      }
      return json({ ...(await seatInfo()), bank: await bankPublic() });
    }
    if (req.method !== "POST") return json({ error: "Dùng GET hoặc POST" }, 405);
    const b = await req.json().catch(() => ({}));
    if (b.action === "register") return json(await register(b));
    if (b.action === "paid") return json({ reg: await reportPaid(b) });
    if (b.action === "lookup") return json(await lookup(b));
    if (b.action === "set") {
      await requireAdmin(req);
      return json(await adminSet(String(b.code || ""), String(b.status || "")));
    }
    throw httpError(400, "Không rõ thao tác");
  } catch (e) {
    return fail(e);
  }
}
