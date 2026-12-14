// Tạo mã VietQR (chuẩn Napas 247) để học viên quét bằng app ngân hàng.
// Không gọi dịch vụ bên ngoài: chuỗi QR được dựng ngay trên máy chủ.
import QRCode from "qrcode";

// Danh sách ngân hàng hay dùng (mã BIN theo danh sách VietQR).
export const BANKS = [
  ["970436", "Vietcombank"],
  ["970415", "VietinBank"],
  ["970418", "BIDV"],
  ["970405", "Agribank"],
  ["970422", "MB Bank"],
  ["970407", "Techcombank"],
  ["970416", "ACB"],
  ["970432", "VPBank"],
  ["970423", "TPBank"],
  ["970403", "Sacombank"],
  ["970441", "VIB"],
  ["970437", "HDBank"],
  ["970443", "SHB"],
  ["970448", "OCB"],
  ["970426", "MSB"],
  ["970440", "SeABank"],
  ["970431", "Eximbank"],
  ["970449", "LPBank (Lộc Phát)"],
  ["970428", "Nam A Bank"],
  ["970409", "Bac A Bank"],
  ["970454", "Bản Việt (BVBank, Timo)"],
  ["970452", "KienlongBank"],
  ["970425", "ABBANK"],
  ["970427", "VietABank"],
  ["970412", "PVcomBank"],
  ["970433", "VietBank"],
  ["970438", "BaoViet Bank"],
  ["970419", "NCB"],
  ["970430", "PGBank"],
  ["970400", "Saigonbank"],
  ["970429", "SCB"],
  ["970408", "GPBank"],
  ["970406", "Vikki (Đông Á)"],
  ["970424", "Shinhan Bank"],
  ["970457", "Woori Bank"],
  ["458761", "HSBC"],
];
export const bankName = (bin) => (BANKS.find((b) => b[0] === bin) || [, ""])[1];

const tlv = (id, value) => {
  const v = String(value);
  if (v.length > 99) throw new Error("Giá trị QR quá dài");
  return id + String(v.length).padStart(2, "0") + v;
};

// CRC-16/CCITT-FALSE (đa thức 0x1021, khởi đầu 0xFFFF), 4 ký tự hex in hoa.
export function crc16(str) {
  let crc = 0xffff;
  for (const ch of Buffer.from(str, "utf8")) {
    crc ^= ch << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

// Chỉ giữ chữ không dấu, số và khoảng trắng (nội dung chuyển khoản phải là ASCII).
export const asciiOnly = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .trim();

export function vietQrPayload({ bin, account, amount, info }) {
  if (!/^\d{6}$/.test(bin || "")) throw new Error("Thiếu mã ngân hàng");
  const acc = String(account || "").replace(/\s+/g, "");
  if (!/^[0-9A-Za-z]{4,19}$/.test(acc)) throw new Error("Số tài khoản không hợp lệ");
  const merchant = tlv("00", "A000000727") + tlv("01", tlv("00", bin) + tlv("01", acc)) + tlv("02", "QRIBFTTA");
  let s = tlv("00", "01") + tlv("01", amount ? "12" : "11") + tlv("38", merchant) + tlv("53", "704");
  if (amount) s += tlv("54", String(Math.round(Number(amount))));
  s += tlv("58", "VN");
  const note = asciiOnly(info).slice(0, 25);
  if (note) s += tlv("62", tlv("08", note));
  s += "6304";
  return s + crc16(s);
}

export const qrSvg = (payload) =>
  QRCode.toString(payload, { type: "svg", errorCorrectionLevel: "M", margin: 2, color: { dark: "#111111", light: "#ffffff" } });
