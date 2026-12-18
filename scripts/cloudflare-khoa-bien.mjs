// Khóa 21 video của khóa Tranh biển Epoxy trên Cloudflare Stream – chạy trên máy tính của bạn:
//   node scripts/cloudflare-khoa-bien.mjs
// Việc nó làm: với từng mã video trong netlify/lib/khoa-bien.mjs, bật "bắt buộc link có chữ ký"
// (requireSignedURLs) và chỉ cho phát trên tên miền của bạn.
// KHÔNG tạo khóa ký mới: khóa ký đang dùng cho khóa Hoa khô dùng được luôn cho video khóa biển.
// Không lưu gì xuống ổ đĩa. Không gửi gì đi đâu ngoài api.cloudflare.com.
import readline from "node:readline";
import { stdin as input, stdout as output } from "node:process";
import { LESSONS } from "../netlify/lib/khoa-bien.mjs";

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

console.log("\n=== Khóa video khóa Tranh biển Epoxy trên Cloudflare Stream ===\n");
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

let problems = 0;
for (const l of LESSONS) {
  if (/^THAY-MA-VIDEO/.test(l.video)) {
    console.log(`  ✗ ${l.title}: chưa dán mã video vào khoa-bien.mjs`);
    problems++;
    continue;
  }
  try {
    const v = await api(`/stream/${l.video}`);
    await api(`/stream/${l.video}`, "POST", { uid: l.video, requireSignedURLs: true, allowedOrigins: domains });
    console.log(`  ✓ ${l.title}${v.readyToStream ? "" : " (video vẫn đang xử lý, vẫn được)"}`);
  } catch (e) {
    console.log(`  ✗ ${l.title}: ${e.message}`);
    problems++;
  }
}
console.log(problems ? `\nCòn ${problems} bài có lỗi ở trên, sửa rồi chạy lại.` : "\nXong. Cả 21 video đã bắt buộc link có chữ ký.");
console.log("Nhớ xóa API Token này trên Cloudflare nếu không dùng nữa.\n");
rl.close();
