# Hệ thống tuyển sinh trực tuyến – Cao đẳng Bách Khoa

Ứng dụng tuyển sinh mẫu chạy trên Node.js, Express, MongoDB/Mongoose và giao diện HTML/CSS/JavaScript. Phiên bản hiện tại gồm trang thông tin tuyển sinh, xác thực ba vai trò, cổng thí sinh, dashboard cán bộ/quản trị, CRUD dữ liệu tuyển sinh, xử lý hồ sơ, thống kê, CSV và xét tuyển minh họa theo chỉ tiêu.

## Công nghệ

- Node.js 18 trở lên, Express 4
- Helmet và express-rate-limit (bảo mật)
- MongoDB, Mongoose 8
- JWT và bcryptjs
- HTML, CSS và JavaScript thuần
- Multer cho tải minh chứng ảnh/PDF
- Nodemailer gửi email thông báo kết quả hồ sơ (SMTP)

## Cấu trúc

```text
config/          Kết nối MongoDB
controllers/     Xử lý API và nghiệp vụ
middleware/      Xác thực, xử lý lỗi và tải tệp
utils/           asyncHandler, tổ hợp môn, token, gửi email (mailer.js)
models/          User, Application, Major, AdmissionRound, Method, Announcement
routes/          Các route REST API
seed/            Dữ liệu demo có thể chạy lặp lại
public/          Trang chủ, quản trị, cổng thí sinh
  css/base.css   Kiểu dùng chung (menu tài khoản, hộp thoại, biểu mẫu)
  js/common.js   Hàm dùng chung: gọi API, menu tài khoản, hộp thoại xác nhận, đổi mật khẩu
uploads/         Tệp minh chứng (không đưa lên Git)
```

## Cài đặt và chạy

1. Cài Node.js 18+ và khởi động MongoDB local, hoặc chuẩn bị MongoDB Atlas.
2. Cài dependencies:

   ```sh
   npm install
   ```

3. Sao chép `.env.example` thành `.env`, sau đó cấu hình `MONGO_URI` và thay `JWT_SECRET` bằng chuỗi bí mật ngẫu nhiên tối thiểu 32 ký tự. Muốn gửi email thì điền thêm các biến `SMTP_*` (xem mục Email thông báo).
4. Khởi tạo dữ liệu demo (tài khoản/resources đã tồn tại và hồ sơ hiện có được giữ nguyên):

   ```sh
   npm run seed
   ```

5. Chạy ứng dụng:

   ```sh
   npm run dev
   ```

   Hoặc `npm start` để chạy không dùng nodemon.

Ứng dụng dừng khởi động khi thiếu `MONGO_URI` hoặc `JWT_SECRET` đủ độ dài. Không dùng tài khoản demo hay secret mẫu cho môi trường thật.

## Tài khoản demo

Seed tạo các tài khoản sau nếu email chưa tồn tại:

| Vai trò | Email | Mật khẩu |
|---|---|---|
| Quản trị viên (`admin`) | `admin@example.com` | `123456` |
| Cán bộ tuyển sinh (`staff`) | `staff@example.com` | `123456` |
| Thí sinh (`candidate`) | `candidate@example.com` | `123456` |

Seed chỉ dành cho local/demo. Đổi mật khẩu và thay JWT secret trước khi triển khai. Nếu các tài khoản demo đã tồn tại với mật khẩu khác, seed không đặt lại mật khẩu.

## Địa chỉ giao diện

- Trang tuyển sinh: `http://localhost:5000/`
- Dashboard cán bộ/quản trị: `http://localhost:5000/admin.html`
- Cổng thí sinh: `http://localhost:5000/portal.html`
- Kiểm tra server: `http://localhost:5000/health`

## Chức năng

- Trang chủ tải ngành, đợt tuyển sinh, phương thức và thông báo từ API; điều hướng theo vai trò đăng nhập.
- Thanh điều hướng có menu thả xuống theo tên tài khoản (Dashboard/Cổng thí sinh, Đổi mật khẩu, Đăng xuất).
- Candidate đăng ký/đăng nhập, đổi mật khẩu, cập nhật hồ sơ tài khoản, xóa hồ sơ nháp, tạo/chỉnh sửa hồ sơ nháp hoặc hồ sơ cần bổ sung, tải minh chứng, nộp và theo dõi ghi chú/kết quả.
- Staff xem/tìm kiếm/lọc/sắp xếp/phân trang hồ sơ, xem chi tiết, yêu cầu bổ sung, duyệt hoặc từ chối, xuất CSV.
- Admin có toàn bộ chức năng staff, CRUD ngành/đợt/phương thức, quản lý thông báo (staff cũng đăng/sửa được, chỉ admin xóa), dashboard thống kê theo trạng thái/ngành/đợt, và công cụ xét tuyển tự động.
- API kiểm soát role ở backend; thí sinh chỉ thao tác hồ sơ thuộc sở hữu mình. Tệp minh chứng không được phục vụ công khai và phải tải qua API có xác thực.
- Dữ liệu ngành, phương thức và đợt được giữ lại nếu còn hồ sơ tham chiếu; đợt cũng không thể xóa khi còn thông báo gắn với đợt đó.
- CSV có BOM UTF-8 và xử lý nội dung ô để giảm rủi ro công thức bảng tính.

## Tính điểm theo tổ hợp xét tuyển

Mỗi phương thức khai báo các tổ hợp được dùng (`subjectCombinations`). Bảng tổ hợp → môn nằm ở `utils/combinations.js` (A00: Toán, Lý, Hóa; A01: Toán, Lý, Anh; D01: Toán, Văn, Anh) và được giao diện đọc qua `GET /api/v1/combinations`, nên server và giao diện luôn khớp. Khi tạo hoặc sửa hồ sơ, thí sinh chọn một tổ hợp thuộc phương thức đã chọn và nhập đủ các môn của tổ hợp (0–10). Server kiểm tra tổ hợp, chỉ giữ điểm các môn thuộc tổ hợp, tự tính `score` bằng tổng và bỏ qua mọi `score` do client gửi lên. Đổi phương thức, tổ hợp hoặc điểm thì điểm được tính lại; khi nộp hồ sơ server tính lại lần nữa. Muốn thêm tổ hợp mới, bổ sung vào `COMBINATIONS` trong `utils/combinations.js`.

## Xét tuyển tự động – logic minh họa

Chỉ admin được chạy xét tuyển và đợt phải ở trạng thái `closed`. Logic mẫu lấy hồ sơ `submitted`/`approved`, sắp theo tổng điểm đã ghi nhận giảm dần (cùng điểm thì ưu tiên nộp sớm), sau đó xét trong chỉ tiêu của từng ngành. Hồ sơ nháp, yêu cầu bổ sung, từ chối và hồ sơ khác không đủ điều kiện sẽ không được xét. Hồ sơ đã trúng tuyển được tính vào chỉ tiêu khi chạy lại để không cấp vượt chỉ tiêu.

**Đây là logic minh họa có thể cấu hình, không phải quy chế tuyển sinh chính thức.** Điểm xét tuyển hiện là tổng 3 môn của tổ hợp thí sinh chọn, do server tự tính; điểm ưu tiên, quy đổi điểm, tiêu chí phụ, đồng điểm, nhiều nguyện vọng và quy định ngành/đợt cần được xác nhận trước khi sử dụng thực tế. Điểm chuẩn trong kết quả chỉ là ngưỡng tạm tính của các hồ sơ được chọn.

## API chính

Tất cả API bắt đầu bằng `/api/v1`. API được bảo vệ dùng header `Authorization: Bearer <token>`.

- Auth: `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PATCH /auth/me`, `PATCH /auth/password`
- Danh mục công khai: `GET /majors`, `GET /admission-rounds`, `GET /methods`, `GET /announcements` (chỉ thông báo đã đăng)
- Thông báo (staff/admin): `GET /announcements/manage`, `POST /announcements`, `PUT /announcements/:id`, `DELETE /announcements/:id` (chỉ admin)
- CRUD ngành/đợt/phương thức: `GET`, `POST`, `PUT /:id`, `DELETE /:id` tại `/majors`, `/admission-rounds`, `/methods` (ghi dữ liệu chỉ dành cho admin)
- Hồ sơ thí sinh: `POST /applications`, `GET /applications/mine`, `PUT /applications/:id`, `DELETE /applications/:id` (chỉ hồ sơ nháp), `POST /applications/:id/submit`, `POST /applications/:id/evidence` (hồ sơ gửi kèm `combination` và `scores` theo tổ hợp, xem mục trên)
- Tổ hợp xét tuyển (công khai): `GET /combinations`
- Xem chi tiết: `GET /applications/:id` (staff/admin xem mọi hồ sơ, thí sinh chỉ xem hồ sơ của mình)
- Cán bộ: `GET /applications` (lọc `major`, `round`, `status`, `minScore`, `maxScore`, `search`; `sort`, `page`, `limit`), `GET /majors/:id/applications?sort=-score`, `GET /applications/stats` (theo trạng thái, ngành, đợt, tỉnh/thành), `PATCH /applications/:id/review` (kèm gửi email kết quả), `GET /applications/export/csv`
- Admin: `POST /applications/auto-admit/:roundId` (kèm gửi email báo trúng tuyển)
- Minh chứng: `GET /applications/:id/evidence/:filename` (candidate sở hữu hồ sơ hoặc staff/admin)

## Email thông báo kết quả hồ sơ

Khi cán bộ duyệt, yêu cầu bổ sung hoặc từ chối hồ sơ (`PATCH /applications/:id/review`) và khi chạy xét tuyển tự động (`POST /applications/auto-admit/:roundId`, báo trúng tuyển), hệ thống gửi email tới thí sinh. Nội dung gồm tên, ngành, đợt, ghi chú của cán bộ và liên kết tới cổng thí sinh (`APP_URL`). Mã nằm ở `utils/mailer.js`.

Cấu hình trong `.env`: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `APP_URL`. Với Gmail dùng `smtp.gmail.com`, cổng 587 và "Mật khẩu ứng dụng" (cần bật xác minh 2 bước). Để trống `SMTP_HOST` thì không gửi email.

- Gửi email không làm hỏng việc duyệt: SMTP lỗi hoặc chưa cấu hình thì hồ sơ vẫn được cập nhật bình thường.
- API review trả thêm `email`: `sent`, `skipped` (chưa cấu hình SMTP hoặc thí sinh không có email) hoặc `failed`. API auto-admit trả `data.emails` với số lượng `sent`/`skipped`/`failed`.
- Nội dung do người dùng nhập (ghi chú, tên) được escape trước khi đưa vào email HTML.

## Bảo mật và dữ liệu

- `.env` và `node_modules/` bị loại khỏi Git; chỉ commit `.env.example`.
- Tệp minh chứng giới hạn 5 MB/tệp và tối đa 5 tệp mỗi hồ sơ, chấp nhận JPEG/PNG/WebP/PDF. MIME do client cung cấp không thay thế bước quét nội dung tệp khi triển khai production.
- Helmet đặt các header bảo mật; trang HTML có Content-Security-Policy chặt (chỉ script cùng nguồn, font từ Google Fonts), API không áp CSP để vẫn xem được tệp minh chứng.
- Rate limit theo IP: đăng nhập/đăng ký tối đa 30 lần mỗi 15 phút (`AUTH_RATE_LIMIT`), mọi API tối đa 300 lần mỗi phút (`API_RATE_LIMIT`); vượt giới hạn trả 429. Khi triển khai sau reverse proxy (Render, Nginx...) đặt `TRUST_PROXY=1`. Giới hạn tắt khi `NODE_ENV=test`.
- Bộ lọc danh sách hồ sơ chỉ nhận chuỗi ObjectId hợp lệ, không nhận toán tử Mongo gửi qua query string.
- CORS dùng allowlist từ `CORS_ORIGINS` (cách nhau bằng dấu phẩy). Nếu không cấu hình biến này, server giữ chế độ demo cho phép mọi origin; trước triển khai công khai cần đặt allowlist, HTTPS, quản lý secret và chính sách lưu trữ dữ liệu phù hợp.
- JWT được lưu phía trình duyệt theo cơ chế hiện tại (`localStorage`); cần đánh giá lại mô hình token/session và biện pháp chống XSS/CSRF cho production.

## Postman

Import `postman/TuyenSinh.postman_collection.json`. Collection phủ toàn bộ 40 endpoint (61 request, chia 8 thư mục), có script tự lưu token và id vào biến collection, kiểm tra mã trạng thái và một số kết quả nghiệp vụ (ví dụ điểm tính theo tổ hợp), kèm thư mục kiểm thử các trường hợp lỗi (401, 403, 400, 404, 409). Cách chạy: chạy `npm run seed`, khởi động server, đặt biến `baseUrl` nếu không dùng cổng 5000, rồi chạy các thư mục theo thứ tự bằng Collection Runner (bỏ thư mục "Upload minh chứng (chọn tệp thủ công)" vì cần chọn tệp thủ công). Luồng hồ sơ dùng tài khoản thí sinh tạm đăng ký ở thư mục "Xác thực (Auth)" nên chạy lại nhiều lần không bị trùng hồ sơ. Thư mục "Close round / Auto admit / Reopen round" tạm đóng đợt demo rồi mở lại.

Chạy bằng dòng lệnh: `npx newman run postman/TuyenSinh.postman_collection.json --env-var "baseUrl=http://localhost:5000/api/v1"` (thêm `--folder "<tên thư mục>"` cho từng thư mục, trừ thư mục "Upload minh chứng (chọn tệp thủ công)" vì thư mục này cần chọn tệp thủ công).

## Kiểm thử và giới hạn đã biết

- Đã kiểm tra cú pháp JavaScript, kết nối MongoDB, `/health` và các tài nguyên giao diện.
- Đã chạy luồng API tích hợp trên MongoDB cho candidate đăng ký/cập nhật/nộp hồ sơ, kiểm tra quyền sở hữu/role, staff tìm kiếm/duyệt, thống kê, xét tuyển đợt đóng và CSV; dữ liệu kiểm thử được dọn sau khi chạy.
- Trước đợt cập nhật gần nhất, đã xem trang chủ/dashboard/cổng thí sinh trong trình duyệt desktop và mobile; kiểm tra điều hướng role, biểu mẫu và tràn ngang ở viewport điện thoại.
- Đợt cập nhật trước (tính điểm theo tổ hợp, Helmet, rate limit, thống kê theo tỉnh, menu tài khoản, thông báo, xóa hồ sơ nháp, đổi mật khẩu) đã được chạy thử trên máy chủ tương thích MongoDB (FerretDB), không phải MongoDB thật. Bố cục, hiệu ứng hover và giao diện điện thoại cần xem lại bằng trình duyệt thật; CSP chưa được thử trên trình duyệt thật.
- Chức năng email: `utils/mailer.js` được kiểm tra bằng máy chủ SMTP giả chạy cục bộ ở 3 tình huống (SMTP hoạt động, SMTP hỏng, chưa cấu hình SMTP), gồm kiểm tra nội dung thư và escape HTML. Việc gọi mailer trong `review` và `autoAdmit` được kiểm tra bằng model giả (không có MongoDB). Chưa chạy lại Newman với MongoDB thật sau khi thêm email và chưa thử với Gmail hay SMTP thật. Các bộ kiểm tra này chưa nằm trong dự án.
- Chưa có bộ kiểm thử tự động end-to-end nằm trong dự án.
- Chưa xác minh logic tuyển sinh theo quy chế chính thức; chưa quét nội dung thực của tệp upload.
- Thông tin liên hệ ở chân trang chủ (`public/index.html`) là dữ liệu mẫu, cần thay bằng thông tin thật của trường.
