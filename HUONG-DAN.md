# Khóa học online bảo mật – Nghề Resin (Cloudflare Stream)

Trang `khoa-hoa-kho.html` không chứa link video nào. Khi học viên bấm vào một bài:

1. Trình duyệt gửi "vé đăng nhập Google" lên máy chủ Netlify.
2. Máy chủ kiểm tra chữ ký của Google. Sau đó máy chủ xem email có trong danh sách đã mua không, và bài này đã được mở chưa (phải xem xong bài trước).
3. Nếu đủ điều kiện, máy chủ xin Cloudflare một link xem **hết hạn sau 5 phút** rồi gửi về trình duyệt. Chia sẻ link này cho người khác cũng không dùng được lâu.
4. Tiến độ học được lưu **trên máy chủ** (Netlify Blobs), nên không ai mở khóa bài bằng cách sửa trình duyệt được.

## Trong thư mục này có gì

| File | Việc nó làm |
|---|---|
| `public/khoa-hoa-kho.html` | Trang khóa học (đăng nhập Google, danh sách bài, trình phát) |
| `public/index.html` | Trang chủ (bản tối giản), nút "Resin hoa khô Phổ Cập" dẫn sang trang khóa học |
| `netlify/lib/course.mjs` | **Danh sách bài + mã video**, xác minh Google, kiểm tra quyền, ký link |
| `netlify/functions/*.mjs` | Các hàm máy chủ: `/api/config`, `/api/lessons`, `/api/play`, `/api/progress`, `/api/admin-lock` |
| `netlify.toml`, `package.json` | Cấu hình cho Netlify |

Trang chủ cũ, trang sản phẩm và trang hỏi đáp đã bỏ. Ai mở link cũ (`/san-pham.html`, `/hoi-dap.html`, `/toi-gian.html`) sẽ được tự chuyển về trang chủ mới. Mọi ảnh đã nằm sẵn trong file, không cần thư mục images.

---

## Bước 1 – Cloudflare Stream (nơi chứa video)

1. Đăng ký tại dash.cloudflare.com bằng ngheresin.com@gmail.com và xác nhận email.
2. Ở menu trái, chọn **Stream** (có thể nằm trong mục *Media*). Mua gói Stream: nhỏ nhất là $5 cho 1.000 phút lưu trữ, đủ cho 12 bài. Lượt xem tính thêm $1 cho mỗi 1.000 phút được xem. Thanh toán bằng thẻ Visa/Mastercard.
3. Bấm **Upload** và kéo 12 file video vào. Chờ đến khi mỗi video hiện trạng thái *Ready*.
4. Bấm vào từng video và chép **Video ID** (chuỗi 32 ký tự). Mở `netlify/lib/course.mjs`, thay `THAY-MA-VIDEO-1` … `THAY-MA-VIDEO-12` bằng các mã đó, rồi sửa tên bài nếu cần. Có thể ghi độ dài bài vào `minutes` (ví dụ `minutes: 14`). Khi đó máy chủ chỉ tính "đã xong" nếu học viên đã mở bài ít nhất 60% thời lượng ấy.
5. Lấy **Customer code**: mở một video, xem phần link nhúng (Embed). Link có dạng `https://customer-XXXXXXXX.cloudflarestream.com/...`. Phần `XXXXXXXX` chính là Customer code.
6. Lấy **Account ID**: nằm ở trang tổng quan tài khoản (cột phải, mục *Account ID*). Bạn cũng có thể chép nó từ thanh địa chỉ trình duyệt: `dash.cloudflare.com/<Account ID>/...`.
7. Tạo **API Token**:
   - Bấm biểu tượng người dùng (góc phải) → **My Profile → API Tokens → Create Token → Create Custom Token**.
   - Đặt tên: `ngheresin-stream`.
   - Permissions: chọn **Account → Stream → Edit**.
   - Bấm **Continue → Create Token**, rồi chép token. Token **chỉ hiện một lần**, nên lưu lại cẩn thận và giữ bí mật.

## Bước 2 – Google Client ID (đăng nhập Google)

1. Vào console.cloud.google.com và tạo dự án mới, ví dụ "Nghe Resin".
2. Vào **APIs & Services → OAuth consent screen**:
   - Chọn **External**.
   - Điền tên app "Nghề Resin" và email ngheresin.com@gmail.com.
   - Bấm **Publish app**.
3. Vào **Credentials → Create credentials → OAuth client ID**:
   - Loại: **Web application**.
   - **Authorized JavaScript origins**: thêm `https://ngheresin.com`, `https://www.ngheresin.com` và `https://<tên-site>.netlify.app`.
4. Chép **Client ID** (kết thúc bằng `.apps.googleusercontent.com`).

## Bước 3 – Đưa lên Netlify qua GitHub

Cách kéo-thả thư mục **không chạy được** hàm máy chủ, nên cần dùng GitHub:

1. Tạo tài khoản github.com, bấm **New repository**, đặt tên `ngheresin-web`, chọn **Private**.
2. Bấm **uploading an existing file** và kéo toàn bộ nội dung thư mục này vào (`public`, `netlify`, `netlify.toml`, `package.json`, …). Sau đó bấm **Commit**.
3. Trên Netlify, vào site của bạn → **Site configuration → Build & deploy → Link repository** → chọn GitHub → chọn `ngheresin-web`.
4. Vào **Site configuration → Environment variables** và thêm các biến sau:

| Tên biến | Giá trị |
|---|---|
| `GOOGLE_CLIENT_ID` | Client ID ở Bước 2 |
| `CF_ACCOUNT_ID` | Account ID ở Bước 1 |
| `CF_API_TOKEN` | API Token ở Bước 1 (giữ bí mật) |
| `CF_CUSTOMER_CODE` | Customer code ở Bước 1 (chỉ phần `XXXXXXXX`) |
| `BUYER_EMAILS` | Email học viên đã mua, cách nhau bởi dấu phẩy |
| `ADMIN_EMAILS` | Email của bạn: `ngheresin.com@gmail.com` |

5. Vào **Deploys → Trigger deploy → Deploy site**.

## Bước 4 – Khóa video (làm một lần, rất quan trọng)

Mặc định, ai có mã video Cloudflare cũng xem được. Để khóa lại:

1. Mở `https://ngheresin.com/khoa-hoa-kho.html` và đăng nhập bằng **email admin**.
2. Bấm nút **"Khóa tất cả video"** ở dòng "Đang học với …". Nút này chỉ admin mới thấy.
3. Khi nút báo **"Đã khóa 12/12 video"** là xong. Từ đây video chỉ xem được qua link có chữ ký.

Khi tải thêm video mới hoặc thay video, nhớ bấm lại nút này.

## Hằng ngày: thêm học viên mới

Vào Netlify → **Environment variables**, sửa `BUYER_EMAILS` và thêm email mới. Sau đó vào **Deploys → Trigger deploy** (mất khoảng 1 phút).

## Kiểm tra sau khi đăng

- Đăng nhập bằng email admin và bấm bài 1: video phải chạy.
- Đăng nhập bằng một email không có trong danh sách: trang phải báo "chưa có quyền học".
- Trong Cloudflare, mở video và thử link xem công khai: sau khi khóa, link đó phải bị từ chối.

## Giới hạn cần biết

- Không hệ thống nào chặn được việc quay màn hình. Link ký chỉ chặn việc **chia sẻ link** và **tải file gốc**.
- Nếu link hết hạn giữa lúc đang xem, trang tự xin link mới và phát tiếp từ chỗ đang xem.
- Cách xin token này phù hợp với dưới khoảng 1.000 lượt mở bài mỗi ngày. Nếu khóa học đông hơn thế, hãy nhắn để chuyển sang tự ký bằng khóa riêng.
