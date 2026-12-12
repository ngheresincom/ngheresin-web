// Cài đặt Cloudflare Stream cho khóa Hoa khô – chạy MỘT LẦN trên máy tính của bạn:
//   node scripts/cloudflare-setup.mjs
// Việc nó làm:
//   1. Kiểm tra 12 mã video trong netlify/lib/course.mjs có trên Cloudflare chưa.
//   2. Bật "bắt buộc link có chữ ký" (requireSignedURLs) và giới hạn tên miền cho từng video.
//   3. Tạo một signing key và in ra 3 giá trị để dán vào Netlify.
// Không lưu gì xuống ổ đĩa. Không gửi gì đi đâu ngoài api.cloudflare.com.
import readline from "node:readline";
import { stdin as input, stdout as output } from "node:process";
import { LESSONS } from "../netlify/lib/course.mjs";

const rl = readline.createInterface({ input, output, terminal: false });
const lines = [];
const waiting = [];
rl.on("line", (l) => (waiting.length ? waiting.shift()(l) : lines.push(l)));
rl.on("close", () => waiting.splice(0).forEach((r) => r("")));
const ask = async (q, def = "") => {
  output.write(def ? `${q} [${def}]: ` : `${q}: `);
  const l = lines.length ? lines.shift() : await new Promise((r) => waiting.push(r));
  return String(l).trim() || def;
};

console.log("\n=== Cài đặt Cloudflare Stream cho khóa Resin hoa khô ===\n");
const accountId = process.env.CF_ACCOUNT_ID || (await ask("Account ID (trang Stream, cột bên phải)"));
const apiToken = process.env.CF_API_TOKEN || (await ask("API Token (quyền Stream: Edit)"));
const domains = (await ask("Tên miền được phép phát video, cách nhau dấu phẩy", "ngheresin.com,www.ngheresin.com"))
  .split(",")
  .map((d) => d.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
  .filter(Boolean);

const api = async (path, method = "GET", body) => {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}${path}`, {
    method,
    headers: { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    const msg = (data.errors || []).map((e) => e.message).join("; ") || `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data.result;
};

let customerCode = "";
let problems = 0;
console.log("\n— Bước 1 và 2: kiểm tra và khóa từng video —");
for (const l of LESSONS) {
  if (/^THAY-MA-VIDEO/.test(l.video)) {
    console.log(`  ✗ ${l.title}: chưa dán mã video vào course.mjs`);
    problems++;
    continue;
  }
  try {
    const v = await api(`/stream/${l.video}`);
    const m = /customer-([a-z0-9]+)\.cloudflarestream\.com/.exec(JSON.stringify(v.playback || v.preview || ""));
    if (m) customerCode = m[1];
    await api(`/stream/${l.video}`, "POST", { uid: l.video, requireSignedURLs: true, allowedOrigins: domains });
    console.log(`  ✓ ${l.title}${v.readyToStream ? "" : " (video vẫn đang xử lý, vẫn được)"}`);
  } catch (e) {
    console.log(`  ✗ ${l.title}: ${e.message}`);
    problems++;
  }
}

console.log("\n— Bước 3: tạo signing key —");
const make = (await ask("Tạo signing key mới? Chỉ cần làm một lần (c/k)", "c")).toLowerCase().startsWith("c");
if (make) {
  const key = await api("/stream/keys", "POST", {});
  console.log("\nDán 3 biến dưới đây vào Netlify (Site configuration → Environment variables).");
  console.log("ĐÂY LÀ KHÓA BÍ MẬT: không gửi qua chat, email, Zalo; không lưu vào file đưa lên GitHub.\n");
  console.log(`CF_STREAM_CUSTOMER_CODE = ${customerCode || "(không tìm thấy, xem trang Stream → một video → Embed, chuỗi sau 'customer-')"}`);
  console.log(`CF_STREAM_KEY_ID        = ${key.id}`);
  console.log(`CF_STREAM_KEY_PEM       = ${key.pem}\n`);
  console.log("Cloudflare chỉ hiện khóa này một lần. Mất thì chạy lại script để tạo khóa mới.");
} else if (customerCode) {
  console.log(`CF_STREAM_CUSTOMER_CODE = ${customerCode}`);
}

console.log(problems ? `\nCòn ${problems} bài có lỗi ở trên, sửa rồi chạy lại.` : "\nXong. Tất cả video đã bắt buộc link có chữ ký.");
console.log("Nhớ xóa API Token này trên Cloudflare nếu không dùng nữa.\n");
rl.close();
