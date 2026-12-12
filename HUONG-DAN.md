# Khóa học online bảo mật – Nghề Resin (bản Cloudflare Stream)

Bản này thay Bunny Stream bằng **Cloudflare Stream**. Trang khóa học, đăng nhập Google, danh sách học viên, khóa bài theo thứ tự và tiến độ lưu trên máy chủ vẫn như cũ.

Khi học viên bấm vào một bài:

1. Trình duyệt gửi "vé đăng nhập Google" lên máy chủ Netlify.
2. Máy chủ kiểm tra chữ ký của Google, rồi xem email có trong danh sách đã mua không và bài đó đã được mở chưa (phải xem xong bài trước).
3. Đủ điều kiện thì máy chủ ký ra một link Cloudflare Stream **hết hạn sau 5 phút** và gửi về. Video đã bật "bắt buộc link có chữ ký", nên mã video trần hay link hết hạn đều không xem được.
4. Trình phát báo khi học viên xem tới 90%. Máy chủ kiểm tra lại rồi mới ghi "đã xong" và mở bài kế tiếp. Tiến độ lưu **trên máy chủ** (Netlify Blobs).

> **Khóa ký (signing key) là bí mật.** Không gửi nó qua chat (kể cả cho Claude), email, Zalo, và không lưu vào file đưa lên GitHub. Chỉ dán vào Netlify.

## Trong thư mục này có gì

| File | Việc nó làm |
|---|---|
| `public/khoa-hoa-kho.html` | Trang khóa học (đăng nhập Google, danh sách bài, trình phát Cloudflare) |
| `netlify/lib/course.mjs` | **Danh sách bài + mã video Cloudflare**, cùng phần xác minh Google, kiểm tra quyền và ký link |
| `netlify/functions/*.mjs` | 4 hàm máy chủ: `/api/config`, `/api/lessons`, `/api/play`, `/api/progress` |
| `scripts/cloudflare-setup.mjs` | Chạy một lần trên máy bạn: khóa từng video và tạo signing key |
| `netlify.toml`, `package.json` | Cấu hình cho Netlify |

**Chép thêm vào thư mục `public/`:** các file website cũ (index.html, san-pham.html, hoi-dap.html, thư mục images, robots.txt, sitemap.xml), file `toi-gian.html` (lấy từ bộ cũ) và file logo `logo-xoay.png`. Thiếu logo thì trang vẫn chạy, chỉ không hiện hình logo ở góc trên.

---

## Bước 1 – Tạo tài khoản Cloudflare và mua Stream

1. Vào **dash.cloudflare.com**, bấm **Sign up**, đăng ký bằng email `ngheresin.com@gmail.com`. Xác nhận email.
2. Ở menu bên trái, mở **Stream** (có thể nằm trong nhóm **Media**).
3. Bấm mua gói Stream và nhập thẻ thanh toán. Gói tính theo số phút video lưu trữ và số phút được xem, không tính theo dung lượng file.

## Bước 2 – Tải 12 video lên và lấy mã video

1. Trong **Stream**, bấm **Upload** (hoặc kéo thả file vào trang). Tải lần lượt 12 video.
2. Chờ đến khi video báo **Ready** (sẵn sàng).
3. Bấm vào từng video và chép **Video ID** (còn gọi là UID, một chuỗi 32 ký tự chữ và số).
4. Mở file `netlify/lib/course.mjs` bằng Notepad (Windows) hoặc TextEdit (Mac). Thay `THAY-MA-VIDEO-1` ... `THAY-MA-VIDEO-12` bằng 12 mã video, giữ nguyên dấu ngoặc kép. Sửa tên bài nếu cần.
5. Nếu muốn, thêm độ dài bài, ví dụ `{ n: 1, title: "...", video: "...", minutes: 14 },`. Khi có `minutes`, máy chủ chỉ tính "đã xong" khi học viên đã mở bài ít nhất 60% thời lượng đó.

Mã video không phải bí mật: sau Bước 4 không ai xem được video chỉ bằng mã.

## Bước 3 – Tạo API Token (để chạy script cài đặt)

1. Ở góc trên bên phải, bấm vào biểu tượng tài khoản → **My Profile** → **API Tokens** → **Create Token**.
2. Chọn **Create Custom Token**:
   - Token name: `Nghe Resin Stream`.
   - Permissions: **Account** → **Stream** → **Edit**.
   - Account Resources: chọn tài khoản của bạn.
3. Bấm **Continue to summary** → **Create Token**, rồi chép token (chỉ hiện một lần).
4. Chép thêm **Account ID**: nằm ở cột bên phải trang chủ tài khoản hoặc trang Stream.

## Bước 4 – Chạy script: khóa video và tạo signing key

Cloudflare chưa có nút trên giao diện để bật "bắt buộc link có chữ ký" cho từng video hay tạo signing key, nên script này làm hộ qua API của Cloudflare.

1. Cài **Node.js** bản LTS từ nodejs.org (bấm Next đến hết).
2. Mở cửa sổ lệnh ngay trong thư mục này:
   - Windows: mở thư mục, bấm vào thanh địa chỉ, gõ `cmd` rồi Enter.
   - Mac: chuột phải vào thư mục → **New Terminal at Folder**.
3. Gõ lệnh sau rồi Enter:
   ```
   node scripts/cloudflare-setup.mjs
   ```
4. Script hỏi lần lượt, bạn dán vào rồi Enter:
   - **Account ID** và **API Token** ở Bước 3.
   - **Tên miền được phép phát video**: Enter để giữ `ngheresin.com,www.ngheresin.com`, hoặc thêm tên miền `....netlify.app` của bạn, cách nhau bằng dấu phẩy.
   - **Tạo signing key mới?** Gõ `c` (có).
5. Script đánh dấu ✓ cho từng bài đã khóa, rồi in ra 3 dòng:
   - `CF_STREAM_CUSTOMER_CODE`
   - `CF_STREAM_KEY_ID`
   - `CF_STREAM_KEY_PEM` (rất dài, đây là khóa bí mật)

   Để nguyên cửa sổ này, chép thẳng từng giá trị vào Netlify ở Bước 6. Cloudflare chỉ hiện khóa một lần; nếu lỡ đóng cửa sổ, chạy lại script và gõ `c` để tạo khóa mới.
6. Xong việc, nên xóa API Token ở Bước 3 (My Profile → API Tokens → Delete).

Sau này tải thêm video mới thì dán mã vào `course.mjs` rồi chạy lại script, lần này gõ `k` (không) ở câu hỏi signing key.

## Bước 5 – Google Client ID (đăng nhập Google)

Nếu đã làm bước này cho bản Bunny thì giữ nguyên Client ID cũ, bỏ qua bước này.

1. Vào console.cloud.google.com, tạo một dự án mới (ví dụ "Nghe Resin").
2. Vào **APIs & Services → OAuth consent screen**:
   - Chọn **External**, điền tên app "Nghề Resin" và email ngheresin.com@gmail.com.
   - Bấm **Publish app** (chuyển sang "In production"). Nếu không, chỉ những email được thêm làm người thử mới đăng nhập được.
3. Vào **Credentials → Create credentials → OAuth client ID**:
   - Loại: **Web application**.
   - **Authorized JavaScript origins** gồm:
     - `https://ngheresin.com`
     - `https://www.ngheresin.com`
     - `https://<tên-site>.netlify.app`
4. Chép **Client ID** (kết thúc bằng `.apps.googleusercontent.com`).

## Bước 6 – Đưa lên Netlify

Cách "kéo thả thư mục" chỉ đăng web tĩnh, **không chạy được** hàm máy chủ. Chọn một trong hai cách dưới.

### Cách A – Qua GitHub (dễ cho lần sau)

1. Tạo tài khoản github.com, bấm **New repository**, đặt tên `ngheresin-web`, chọn **Private**.
2. Bấm **uploading an existing file**. Kéo **toàn bộ nội dung** thư mục này vào: `public`, `netlify`, `scripts`, `netlify.toml`, `package.json`, `HUONG-DAN.md`. **Không** kéo thư mục `node_modules` (nếu có). Bấm **Commit changes**.
3. Trên Netlify, mở site của bạn → **Site configuration → Build & deploy → Link repository**, chọn GitHub, chọn `ngheresin-web`. Netlify tự đọc `netlify.toml`.

### Cách B – Netlify CLI (không cần GitHub)

Trong cửa sổ lệnh mở ở thư mục này (như Bước 4), gõ lần lượt:
```
npm install
npm install -g netlify-cli
netlify login
netlify link
netlify deploy --prod
```
`netlify login` mở trình duyệt để bạn tự đăng nhập Netlify. `netlify link` hỏi site nào, chọn site ngheresin của bạn.

### Điền biến môi trường

Vào **Site configuration → Environment variables**:

| Tên biến | Giá trị |
|---|---|
| `GOOGLE_CLIENT_ID` | Client ID ở Bước 5 |
| `CF_STREAM_CUSTOMER_CODE` | Dòng thứ nhất script in ra |
| `CF_STREAM_KEY_ID` | Dòng thứ hai script in ra |
| `CF_STREAM_KEY_PEM` | Dòng thứ ba script in ra (bí mật, dán nguyên cả chuỗi dài) |
| `BUYER_EMAILS` | Email học viên đã mua, cách nhau bởi dấu phẩy: `an@gmail.com, binh@gmail.com` |
| `ADMIN_EMAILS` | Email của bạn, để xem mọi bài không cần theo thứ tự: `ngheresin.com@gmail.com` |

**Xóa** các biến cũ `BUNNY_LIBRARY_ID` và `BUNNY_TOKEN_KEY` nếu còn.

Rồi vào **Deploys → Trigger deploy → Deploy site** (với Cách B thì chạy lại `netlify deploy --prod`).

## Hằng ngày: thêm học viên mới

Vào Netlify → **Environment variables** → sửa `BUYER_EMAILS`, thêm email mới vào cuối. Sau đó vào **Deploys → Trigger deploy** để áp dụng (khoảng 1 phút).

## Kiểm tra sau khi đăng

1. Mở `https://ngheresin.com/khoa-hoa-kho.html`, đăng nhập bằng email admin. Bấm bài 1, video phải chạy.
2. Đăng nhập bằng một email không có trong danh sách. Trang phải báo "chưa có trong danh sách học viên".
3. Đăng nhập bằng email học viên. Chỉ bài 1 mở; xem tới 90% thì bài 2 tự mở. Đăng nhập lại trên máy khác, tiến độ vẫn còn.
4. Kiểm tra link hết hạn: trên máy tính, chuột phải vào khung video → **Inspect** (Kiểm tra), tìm thẻ `iframe` và chép link dạng `https://customer-....cloudflarestream.com/<chuỗi dài>/iframe`. Đợi hơn 5 phút rồi dán link đó vào tab mới: phải báo lỗi, không phát được.
5. Kiểm tra mã video trần: mở `https://customer-<CF_STREAM_CUSTOMER_CODE>.cloudflarestream.com/<một mã video>/iframe`. Phải báo lỗi, không phát được.

Nếu bước 1 báo lỗi, vào Netlify → **Logs → Functions** → `play` để xem lỗi. Hay gặp nhất: dán thiếu một phần `CF_STREAM_KEY_PEM`, hoặc tên miền chưa có trong danh sách ở Bước 4.

## Giới hạn cần biết

- Không hệ thống nào chặn được việc quay màn hình. Link ký chỉ chặn việc **chia sẻ link** và **tải file gốc**.
- Một email có thể bị dùng chung nếu học viên đưa mật khẩu Google cho người khác (hiếm, vì đó là tài khoản cá nhân của họ).
- Phiên đăng nhập Google kéo dài khoảng 1 giờ. Hết hạn, trang tự hiện lại nút đăng nhập.
- Nếu video đứng lâu rồi bấm phát tiếp mà báo lỗi, bấm lại tên bài để lấy link mới.
