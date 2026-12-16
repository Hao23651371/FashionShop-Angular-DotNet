# Hợp đồng API FashionShop (Angular 21 ↔ ASP.NET Core 10)

> **Tài liệu dùng chung cho 2 agent:** Antigravity (FE Angular 21) và Codex (BE ASP.NET Core 10 + PostgreSQL 17/pgvector).  
> **Nguồn đối chiếu:** Project Java Spring Boot gốc (`HEAD 4ac03b7`, package `com.iuh.fashionshop`), `mcp-server/index.js`, `n8n-workflows/fashionshop-daily-report-pro.json`, `postman/FashionShop.postman_collection.json`.  
> **Nguyên tắc nghiệp vụ:** Bảo toàn hành vi hiện có của mã nguồn Java gốc. Các điểm chưa thống nhất giữa các luồng (phí giao hàng, định nghĩa doanh thu, ngưỡng tồn kho, ví điện tử mô phỏng, nhánh OTP demo `111111`, mật khẩu reset mặc định `FashionShop@123`) được giữ nguyên theo đúng vị trí từng luồng và ghi chú trực tiếp tại endpoint tương ứng.  
> **Bảo mật:** Tài liệu này không chứa mật khẩu, API key hay secret thật. Mọi giá trị cấu hình nhạy cảm phải nạp từ biến môi trường / User Secrets / cấu hình local bị gitignore.

---

## 1. Quy ước chung

> Các mục gắn nhãn **[Đề xuất mới]** là quyết định thiết kế cho kiến trúc tách FE/BE mới, không phải hành vi có sẵn trong bản Java MVC.

### 1.1. Môi trường & Base Path **[Đề xuất mới]**
- **Backend API (local):** `http://localhost:5000`
- **Frontend Angular (local):** `http://localhost:4200` (dùng `proxy.conf.json` chuyển tiếp `/api/**` sang `http://localhost:5000` nên request từ trình duyệt đi cùng origin, **không cần CORS** cho luồng qua proxy; chỉ bật CORS cho `http://localhost:4200` nếu FE gọi thẳng `http://localhost:5000`).
- **Base Path API:** `/api/v1` (mọi endpoint mới nằm dưới `/api/v1/...`; thêm `GET /api/v1/health` cho kiểm tra kết nối).
- **Định dạng dữ liệu:** JSON (`application/json; charset=utf-8`), ngoại trừ:
  - Upload ảnh sản phẩm: `multipart/form-data`.
  - Chatbot streaming: `text/plain; charset=utf-8` (chunked plain text, **không** dùng SSE `event:/data:` framing — giữ đúng hành vi `ChatbotController.java`).
  - Xuất Excel: `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.
  - Xuất PDF: `application/pdf`.
- **Tên thuộc tính JSON:** `camelCase` cho toàn bộ API mới. *(Lưu ý: nhóm endpoint MCP/Report giữ hoặc ánh xạ rõ tên trường để tương thích client n8n/MCP hiện có).*

### 1.2. Ngày giờ & Tiền tệ
- **Múi giờ nghiệp vụ:** `Asia/Ho_Chi_Minh` (`UTC+07:00`).
- **Định dạng ngày:** ISO-8601 `YYYY-MM-DD` (ví dụ `2026-12-15`).
- **Định dạng ngày giờ:** ISO-8601 `YYYY-MM-DDTHH:mm:ss` (hoặc có offset `+07:00`). Các trường hiển thị chuỗi định dạng sẵn (`formattedRevenue`, `reportDate` `dd/MM/yyyy`) chỉ giữ ở những API mà bản Java gốc có trả.
- **Tiền tệ (VND):** Kiểu `decimal` (C#) / `number` (JSON), đơn vị VNĐ, độ chính xác CSDL `NUMERIC(15,2)`. Quy tắc làm tròn chiết khấu phần trăm: `HALF_UP` đến hàng đơn vị (`0` chữ số thập phân).

### 1.3. Phân trang **[Đề xuất mới]**
- Bản Java cũ dùng lẫn **1-based** (`/` home mặc định `size=10`, `/shop` mặc định `size=12`) và **0-based** (`/admin/users`, `/admin/categories`, `/admin/products`, `/admin/inventory` mặc định `page=0, size=10`).
- **Quy ước thống nhất cho API mới [Đề xuất mới]:** Mọi endpoint phân trang dùng `page` (**1-based**, mặc định `1`) và `pageSize` (clamp `1..50`, mặc định `10` hoặc `12` theo từng màn hình như bảng endpoint).
- **Envelope phân trang chuẩn `PagedResponse<T>` [Đề xuất mới]:**
  ```json
  {
    "items": [],
    "page": 1,
    "pageSize": 10,
    "totalItems": 42,
    "totalPages": 5
  }
  ```

### 1.4. Xác thực & Ủy quyền (JWT Bearer) **[Đề xuất mới]**
- **Cơ chế xác thực:** **JWT Bearer Token** (`Authorization: Bearer <accessToken>`) kết hợp **Refresh Token qua `HttpOnly` Cookie**:
  - **Access Token (JWT HS256):** Chứa claims tối thiểu `sub` (`accountId`), `email`, `role` (`ADMIN` | `STAFF` | `CUSTOMER`), `profileId`, `jti`; thời hạn đề xuất `30` phút (`1800` giây). **Chỉ trả trong JSON response và lưu trong RAM ở FE (Angular `AuthService` signal), không lưu `localStorage`.**
  - **Refresh Token (chỉ đi qua Cookie `HttpOnly`):** Chuỗi ngẫu nhiên bảo mật lưu dạng băm (hash) trong PostgreSQL kèm **hạn tuyệt đối `7 ngày` (`604800` giây) tính từ lần đăng nhập** (khớp `server.servlet.session.timeout=7d` của Java):
    - `POST /api/v1/auth/login` đặt cookie bằng `Set-Cookie: fs_refresh_token=<token>; HttpOnly; SameSite=Lax; Path=/api/v1/auth/token; Max-Age=604800` (thêm `Secure` khi chạy HTTPS/Production) để trình duyệt giữ cookie bền vững qua các lần đóng/mở trình duyệt. **Không trả `refreshToken` trong JSON body.**
    - Khi gọi `POST /api/v1/auth/token/refresh`, BE xoay vòng (rotation) sinh Refresh Token mới nhưng **giữ nguyên mốc hết hạn tuyệt đối 7 ngày từ lần đăng nhập ban đầu** (`Max-Age` của cookie mới đặt bằng số giây còn lại đến mốc hết hạn đó, không gia hạn vô hạn), đồng thời vô hiệu hóa token cũ và phát hiện tái sử dụng.
    - **Phạm vi cookie chặt:** Nhờ tách 2 endpoint token sang nhánh riêng `/api/v1/auth/token/refresh` và `/api/v1/auth/token/logout` với `Path=/api/v1/auth/token`, trình duyệt **chỉ** tự gửi `fs_refresh_token` tới đúng 2 endpoint này (không gửi tới `/login`, `/me`, `/register/*`, `/forgot-password/*`).
    - **Chống CSRF riêng cho `/api/v1/auth/token/refresh` và `/api/v1/auth/token/logout`:** Do 2 endpoint này đọc cookie trình duyệt tự gửi, BE bắt buộc kiểm tra đồng thời: (1) `Origin` khớp origin FE cho phép (`http://localhost:4200` khi dev hoặc domain production) và chặn `Sec-Fetch-Site: cross-site`, (2) header tùy chỉnh `X-Requested-With: XMLHttpRequest` do Angular gửi lên. `SameSite=Lax` chỉ là lớp hỗ trợ bổ sung, không thay thế hai kiểm tra trên. Toàn bộ các endpoint còn lại chỉ dùng `Authorization: Bearer <accessToken>` nên **không cần CSRF**.
    - **Hành vi khi `logout` & Access Token còn hạn:** Khi gọi `POST /api/v1/auth/token/logout`, BE thu hồi Refresh Token trong PostgreSQL và xóa cookie (`Max-Age=0`), còn FE xóa ngay Access Token trong RAM. **Chấp nhận hành vi JWT stateless:** Access Token đã cấp trước đó vẫn còn hiệu lực chữ ký tối đa tới khi hết hạn (tối đa `30` phút) mà không cần blacklist/Redis; mọi lần `refresh` kế tiếp đều bị từ chối `401` (và với tài khoản bị khóa `BANNED`, các thao tác nhạy cảm/refresh bị chặn ngay). *(Postman/Swagger test bằng Cookie Jar có sẵn — không cần luồng truyền `refreshToken` qua JSON body).*
  - **Lưu ý Angular 21 SSR:** Các trang công khai (`/`, `/shop`, `/sale`, `/shop/:id`, `/terms`) render SSR bình thường. Các trang cần đăng nhập (`/account`, `/cart`, `/checkout`, `/orders`, `/admin/**`) không đọc token trên server SSR và không redirect sớm gây nhấp nháy; ở trình duyệt (`isPlatformBrowser`), khi khởi động/F5 `APP_INITIALIZER` gọi `POST /api/v1/auth/token/refresh` để khôi phục Access Token vào RAM, `HttpInterceptor` gắn `Authorization: Bearer <accessToken>` và tự gọi refresh (dùng hàng đợi chống gọi trùng) khi gặp `401`.
- **Nhóm quyền:**
  - `Public`: Không cần đăng nhập.
  - `Authenticated`: Đã gửi Access Token hợp lệ (mọi role `CUSTOMER`, `STAFF`, `ADMIN`). Tài nguyên cá nhân (`orders`, `cart`, `wishlist`, `addresses`) **bắt buộc** kiểm tra quyền sở hữu theo claims của JWT.
  - `STAFF+`: Role `STAFF` hoặc `ADMIN`.
  - `ADMIN`: Chỉ role `ADMIN`.
  - `Service (n8n/MCP)` **[Đề xuất mới]**: Header `X-Api-Key` tách quyền theo biến môi trường (không ghi key thật vào hợp đồng hay Git):
    - `API_KEYS__N8N_REPORTS`: dùng cho `/api/v1/reports/**`. Nhóm endpoint báo cáo chấp nhận **hoặc** `X-Api-Key` hợp lệ **hoặc** JWT Bearer có role `STAFF`/`ADMIN`. **Cho phép key rỗng (bypass) CHỈ trong môi trường `ASPNETCORE_ENVIRONMENT=Development` (local dev); Staging/Production bắt buộc từ chối `401`.**
    - `API_KEYS__MCP_READ`: chỉ đọc cho 6 endpoint `GET /api/v1/mcp/*`.
    - `API_KEYS__MCP_COUPON_WRITE`: quyền ghi cho `POST /api/v1/mcp/coupons`.

### 1.5. Cấu trúc lỗi chuẩn & Mã HTTP **[Đề xuất mới]**
- **Thành công:** `200 OK`, `201 Created`, `204 No Content`.
- **Lỗi:** `400 Bad Request` (validation/nghiệp vụ), `401 Unauthorized` (chưa đăng nhập / sai thông tin đăng nhập), `403 Forbidden` (thiếu quyền role hoặc không phải chủ sở hữu / tài khoản bị khóa), `404 Not Found`, `409 Conflict` (trùng email/mã/SKU hoặc tranh chấp tồn kho optimistic lock), `422 Unprocessable Entity` (tuỳ chọn cho lỗi trạng thái nghiệp vụ), `500 Internal Server Error`, `503 Service Unavailable` (DB hoặc Ollama/AI lỗi).
- **Cấu trúc JSON lỗi `ApiErrorResponse` [Đề xuất mới]:**
  ```json
  {
    "code": "VALIDATION_ERROR",
    "message": "Thông tin đăng ký chưa hợp lệ. Vui lòng kiểm tra lại.",
    "errors": {
      "email": ["Email không đúng định dạng Gmail."],
      "password": ["Mật khẩu phải từ 6 đến 50 ký tự."]
    },
    "traceId": "00-..."
  }
  ```

### 1.6. Danh sách Enum chuẩn (từ `com.iuh.fashionshop.model.enums`)
| Enum | Giá trị hợp lệ | Ghi chú đối chiếu Java |
|---|---|---|
| `Role` | `ADMIN`, `STAFF`, `CUSTOMER` | Hiển thị: Quản trị viên, Nhân viên, Khách hàng |
| `AccountStatus` | `ACTIVE`, `BANNED` | |
| `CategoryStatus` | `VISIBLE`, `HIDDEN` | |
| `ProductStatus` | `ACTIVE`, `INACTIVE` | |
| `VariantStatus` | `ACTIVE`, `INACTIVE` | |
| `Gender` | `MALE`, `FEMALE`, `UNISEX` | |
| `OrderStatus` | `PENDING`, `CONFIRMED`, `SHIPPING`, `COMPLETED`, `CANCELLED` | *Lưu ý: một số query thống kê/đơn hàng cũ còn check chuỗi legacy `PROCESSING`, `DELIVERED` không có trong enum.* |
| `PaymentMethod` | `COD`, `BANK_TRANSFER`, `E_WALLET` | |
| `PaymentStatus` | `UNPAID`, `PAID`, `FAILED` | *`DailyReportService` có nhánh switch `"REFUNDED"` nhưng không có trong enum.* |
| `DiscountType` | `PERCENT`, `FIXED_AMOUNT`, `FREESHIP` | |
| `CouponStatus` | `ACTIVE`, `PAUSED`, `UPCOMING`, `EXPIRED`, `DISABLED`, `INACTIVE` | `UPCOMING`/`EXPIRED` chủ yếu là trạng thái tính động (`computedStatus`). |
| `CustomerTargetType` | `ALL`, `NEW_CUSTOMER`, `VIP` | |
| `StockMovementType` | `IMPORT`, `SALE`, `CANCELLED_ORDER`, `ADJUSTMENT` | |

---

## 2. Bảng Endpoint theo Module

### Module 1: Hệ thống, Xác thực & OTP (`/api/v1/health`, `/api/v1/auth`)

| Method & URL mới | Chức năng / Người gọi | Quyền | Request DTO / Params | Response DTO | HTTP Codes | Nguồn Java & Ghi chú hành vi |
|---|---|---|---|---|---|---|
| `GET /api/v1/health` | Kiểm tra API & kết nối PostgreSQL **[Đề xuất mới]** | Public | — | `HealthResponse` | `200`, `503` | Thay thế `checkDatabaseConnection` trong `AuthController.showLoginPage` (`SELECT 1`, timeout 2s). |
| `GET /api/v1/auth/me` | Lấy thông tin tài khoản hiện tại + badge giỏ/yêu thích **[Đề xuất mới]** | Public (có `Authorization: Bearer` thì trả thông tin user; không có trả `authenticated: false`) | — | `CurrentUserResponse` | `200` | Thay `GlobalModelAttributes`, `CartModelAdvice`, `WishlistModelAdvice`. |
| `POST /api/v1/auth/login` | Đăng nhập bằng Email hoặc SĐT, cấp JWT Access Token (JSON) & đặt Refresh Token (`Set-Cookie` `HttpOnly`) | Public | `LoginRequest` (`credential`, `password`) | `LoginResponse` (`accessToken`, `expiresInSeconds`, `tokenType`, thông tin user, `redirectPath`) + `Set-Cookie: fs_refresh_token` (`Path=/api/v1/auth/token`) | `200`, `400`, `401` (`email`/`password`), `403` (`locked`), `503` (`db_error`) | `SecurityConfig.customAuthenticationProvider` + `AccountUserDetailsService.loadUserByUsername`. Cho phép đăng nhập bằng email hoặc SĐT (strip `[\s.-]`). Ghi `lastLoginAt = now()`. **Quirk gốc:** `customAuthenticationProvider` không chặn `emailVerified == false`, nhưng failure handler có nhánh `unverified`. |
| `POST /api/v1/auth/token/refresh` | Làm mới Access Token từ cookie `fs_refresh_token` + xoay vòng cookie mới **[Đề xuất mới]** | Cookie `fs_refresh_token` + CSRF (`Origin`/`Sec-Fetch-Site` + `X-Requested-With`) | *(Body rỗng — đọc cookie)* | `RefreshTokenResponse` (`accessToken`, `expiresInSeconds`, `tokenType`) + `Set-Cookie: fs_refresh_token` mới | `200`, `401` (thiếu/hết hạn/đã thu hồi), `403` (sai Origin/CSRF hoặc tài khoản `BANNED`) | Rotation refresh token mới và vô hiệu hóa token cũ; kiểm tra trạng thái tài khoản không bị `BANNED`. |
| `POST /api/v1/auth/token/logout` | Đăng xuất, thu hồi Refresh Token trong DB và xóa cookie `fs_refresh_token` | Cookie `fs_refresh_token` + CSRF (`Origin`/`Sec-Fetch-Site` + `X-Requested-With`) | *(Body rỗng — đọc cookie)* | `MessageResponse` + xóa cookie (`Max-Age=0`) | `200`, `403` (sai Origin/CSRF) | `SecurityConfig.logout`, `AuthController.logout`. Client đồng thời xóa Access Token trong RAM. |
| `POST /api/v1/auth/register/send-otp` | Kiểm tra form đăng ký & gửi OTP 6 số (lưu tạm pending 5 phút) | Public | `RegisterSendOtpRequest` | `RegisterSendOtpResponse` | `200`, `400` (`errors` map), `409` | `AuthController.sendRegisterOtp`, `AccountService.initiateRegistration`, `dto/RegisterForm`. **Giữ hành vi gốc:** email bắt buộc `@gmail.com`, mật khẩu `6..50` ký tự không khoảng trắng, kiểm tra trùng SĐT với user khác; không ghi DB cho tới khi verify OTP; nhánh demo chấp nhận OTP `111111`. |
| `POST /api/v1/auth/register/verify-otp` | Xác minh OTP đăng ký & tạo Account + UserProfile | Public | `VerifyOtpRequest` (`email`, `otp`) | `VerifyOtpResponse` (`success`, `message`, `expired`) | `200`, `400` | `AuthController.verifyRegisterOtp`, `AccountService.verifyRegistrationOtp`. Chấp nhận OTP `111111` (kể cả khi hết hạn) hoặc khớp mã trong 5 phút. Tạo `CUSTOMER`/`ACTIVE`/`emailVerified=true`, lưu SĐT đã strip `[\s.-]` (không tự đổi `+84` sang `0`). |
| `POST /api/v1/auth/register/resend-otp` | Gửi lại OTP đăng ký (tạo mã mới, hạn mới 5 phút) | Public | `ResendOtpRequest` (`email`) | `MessageResponse` | `200`, `400` | `AuthController.resendRegisterOtp`, `AccountService.resendRegistrationOtp`. |
| `POST /api/v1/auth/forgot-password/send-otp` | Gửi OTP đặt lại mật khẩu qua Email/SĐT | Public | `ForgotPasswordSendOtpRequest` (`credential`) | `ForgotPasswordSendOtpResponse` (`email`, `maskedCredential`, `message`) | `200`, `400`, `404` | `AuthController.sendForgotPasswordOtp`, `AccountService.initiateForgotPassword`, `forgot-password.js`. Cho phép mọi domain email (FE chặn 11 typo Gmail phổ biến) hoặc tra SĐT chính xác; lưu OTP + hạn 5 phút vào `account.verification_code/expiry`. |
| `POST /api/v1/auth/forgot-password/verify-otp` | Kiểm tra OTP quên mật khẩu (chưa xóa mã) | Public | `VerifyOtpRequest` (`email`, `otp`) | `MessageResponse` | `200`, `400` | `AuthController.verifyForgotPasswordOtp`, `AccountService.verifyResetOtp`. Chấp nhận mã demo `111111`. |
| `POST /api/v1/auth/forgot-password/resend-otp` | Gửi lại OTP quên mật khẩu | Public | `ResendOtpRequest` (`email`) | `MessageResponse` | `200`, `400` | `AuthController.resendForgotPasswordOtp`, `AccountService.resendResetOtp`. |
| `POST /api/v1/auth/forgot-password/reset` | Đặt lại mật khẩu mới bằng OTP | Public | `ResetPasswordRequest` (`email`, `otp`, `newPassword`, `confirmPassword`) | `MessageResponse` | `200`, `400` | `AuthController.resetPasswordWithOtp`, `AccountService.resetPasswordWithOtp`. **Khác biệt gốc:** mật khẩu mới bắt buộc **≥ 8 ký tự** (khác đăng ký là 6–50), kiểm tra lại OTP (vẫn chấp nhận `111111`), xóa `verificationCode/Expiry` sau khi đổi. |

---

### Module 2: Hồ sơ cá nhân, Sổ địa chỉ & Đổi mật khẩu (`/api/v1/account`, `/api/v1/admin/account`)

| Method & URL mới | Chức năng / Người gọi | Quyền | Request DTO / Params | Response DTO | HTTP Codes | Nguồn Java & Ghi chú hành vi |
|---|---|---|---|---|---|---|
| `GET /api/v1/account/profile` | Xem hồ sơ khách, thống kê cá nhân & danh sách địa chỉ | Authenticated | — | `AccountProfileResponse` | `200`, `401` | `AccountController.account` (`GET /account`). `processingCount` đếm `PENDING, CONFIRMED, PROCESSING, SHIPPING`. **Quirk gốc:** `wishlistCount` ở `/account` đếm toàn bộ bảng `wishlist_item`, còn ở `/account/security` & `/wishlist` lọc `product=ACTIVE & category=VISIBLE` — trả rõ hoặc đồng bộ theo màn hình, ghi nhận chênh lệch. |
| `PUT /api/v1/account/profile` | Cập nhật hồ sơ khách | Authenticated | `UpdateCustomerProfileRequest` | `AccountProfileResponse` | `200`, `400`, `401`, `409` | `AccountController.updateProfile`. `fullName` 2–100 ký tự; `phone` bắt buộc (đổi `+84`→`0`, regex `^0[35789]\d{8}$`, không trùng user khác); `birthDate` bắt buộc (tuổi `15..120`, không là hôm nay/tương lai). |
| `PUT /api/v1/account/password` | Đổi mật khẩu khách hàng | Authenticated | `ChangePasswordRequest` | `MessageResponse` | `200`, `400`, `401` | `AccountController.changePassword`. Kiểm tra mật khẩu cũ, mật khẩu mới **≥ 6 ký tự**, khác mật khẩu cũ, trùng `confirmPassword`. |
| `GET /api/v1/account/addresses` | Danh sách sổ địa chỉ | Authenticated | — | `List<ShippingAddressDto>` | `200`, `401` | `AccountController.account` (sắp xếp `defaultAddress DESC, id DESC`). |
| `POST /api/v1/account/addresses` | Thêm địa chỉ giao hàng mới | Authenticated | `CreateAddressRequest` | `ShippingAddressDto` | `201`, `400`, `401` | `AccountController.addAddress`. `address` bắt buộc; `recipientName`/`recipientPhone` trống thì lấy từ `UserProfile`. Địa chỉ đầu tiên tự động `defaultAddress = true`. |
| `PUT /api/v1/account/addresses/{id}` | Cập nhật địa chỉ thuộc sở hữu | Authenticated | `UpdateAddressRequest` | `ShippingAddressDto` | `200`, `400`, `401`, `403`, `404` | `AccountController.updateAddress`. Chỉ cập nhật `recipientName`/`recipientPhone` khi không rỗng; nếu `defaultAddress = true` thì bỏ cờ cũ (không tự bỏ cờ mặc định khi gửi `false`). |
| `PATCH /api/v1/account/addresses/{id}/default` | Đặt địa chỉ mặc định | Authenticated | — | `MessageResponse` | `200`, `401`, `403`, `404` | `AccountController.setDefaultAddress`. |
| `DELETE /api/v1/account/addresses/{id}` | Xóa địa chỉ giao hàng | Authenticated | — | `MessageResponse` | `200`, `401`, `403`, `404` | `AccountController.deleteAddress`. Nếu xóa địa chỉ mặc định thì tự gán địa chỉ đầu tiên còn lại làm mặc định. |
| `GET /api/v1/admin/account` | Xem hồ sơ Admin/Staff | STAFF+ | — | `AdminProfileResponse` | `200`, `401`, `403` | `AdminAccountController.account`. |
| `PUT /api/v1/admin/account/profile` | Cập nhật hồ sơ Admin/Staff | STAFF+ | `UpdateAdminProfileRequest` | `AdminProfileResponse` | `200`, `400`, `401`, `403`, `409` | `AdminAccountController.updateProfile`. **Khác biệt gốc so với khách:** `phoneNumber` & `birthDate` là **tùy chọn**; `phoneNumber` chỉ strip `[\s.-]` (không đổi `+84`→`0`); `birthDate` chỉ chặn ngày tương lai (không check tuổi `15..120`). |
| `PUT /api/v1/admin/account/password` | Đổi mật khẩu Admin/Staff | STAFF+ | `ChangePasswordRequest` | `MessageResponse` | `200`, `400`, `401`, `403` | `AdminAccountController.changePassword` (mật khẩu mới trim ≥ 6 ký tự, khác cũ, khớp xác nhận). |

---

### Module 3: Storefront, Sản phẩm, Sale & Tìm kiếm 3 tầng (`/api/v1/products`, `/api/v1/categories`, `/api/v1/sale`)

| Method & URL mới | Chức năng / Người gọi | Quyền | Request DTO / Params | Response DTO | HTTP Codes | Nguồn Java & Ghi chú hành vi |
|---|---|---|---|---|---|---|
| `GET /api/v1/categories` | Danh mục đang hiển thị (`VISIBLE`) cho menu/bộ lọc | Public | — | `List<PublicCategoryDto>` | `200` | `ShopController.list` (`status = VISIBLE`, sort `name ASC`). |
| `GET /api/v1/products/latest` | Sản phẩm mới nhất cho Trang chủ | Public | `page=1`, `pageSize=10` | `PagedResponse<ProductCardDto>` | `200` | `UserController.home` (`GET /`). Chỉ lấy `product=ACTIVE & category=VISIBLE`, sort `createdAt DESC, id DESC`. |
| `GET /api/v1/products` | Danh sách cửa hàng (lọc, sắp xếp, phân trang) | Public | `keyword?`, `categoryId?`, `gender=ALL`, `priceRange?`, `sort=newest`, `onSaleOnly=false`, `page=1`, `pageSize=12` | `PagedResponse<ProductCardDto>` | `200` | `ShopController.list` (`GET /shop`). `gender`: `MALE`→`MALE\|UNISEX`, `FEMALE`→`FEMALE\|UNISEX`, `UNISEX`→`UNISEX`. `priceRange` theo `effectivePrice`: `under500` (`<500k`), `500to1m` (`500k..1m` gồm 2 đầu), `1mto2m` (`>1m..2m`), `above2m` (`>2m`). `sort`: `newest`, `price-asc`, `price-desc`, `name-asc`, `discount-desc`. |
| `GET /api/v1/products/{id}` | Chi tiết sản phẩm + biến thể + SP liên quan | Public | Path `id` | `ProductDetailResponse` (`product`, `relatedProducts` tối đa 4, `isWishlisted`) | `200`, `404` | `ShopController.detail` (`GET /shop/{id}`). Trả `404` nếu sản phẩm `INACTIVE` hoặc danh mục `HIDDEN`. `sizes` sắp theo `XS, S, M, L, XL, 2XL, 3XL, XXL, FREESIZE`. |
| `GET /api/v1/sale` | Trang Sale (sản phẩm đang giảm + mã giảm giá active) | Public | `gender=ALL`, `sort=discount-desc` | `SalePageResponse` (`products`, `totalCount`, `maxDiscount`, `coupons`) | `200` | `SaleController.sale` (`GET /sale`). Không phân trang (lấy tối đa 100 SP giảm giá); `maxDiscount` tính trước khi lọc giới tính; `isOnSale = salePrice > 0 && salePrice < price`. |
| `GET /api/v1/products/search` | Gợi ý tìm kiếm thông minh 3 tầng (từ khóa → không dấu → vector) | Public | `q` (required), `limit=6` (clamp `1..20`) | `List<ProductSearchSuggestionDto>` | `200`, `400` (thiếu `q`) | `ProductSearchController.search`, `ProductSearchService`. `q` rỗng trả `[]`. Tầng 3 vector **chỉ chạy khi tầng 1+2 không có kết quả và `q.length >= 2`**, lấy tối đa `3` ứng viên. **Lưu ý ngưỡng gốc:** `ProductSearchService` lọc `distance <= 0.6` (`vector.search.max-distance`), `ProductSearchController` lọc tiếp `<= 1.0`. Nếu Ollama tắt, vẫn trả kết quả tầng 1+2. |

---

### Module 4: Yêu thích & Giỏ hàng (`/api/v1/wishlist`, `/api/v1/cart`)

| Method & URL mới | Chức năng / Người gọi | Quyền | Request DTO / Params | Response DTO | HTTP Codes | Nguồn Java & Ghi chú hành vi |
|---|---|---|---|---|---|---|
| `GET /api/v1/wishlist` | Danh sách sản phẩm yêu thích | Authenticated | — | `WishlistResponse` (`items: ProductCardDto[]`, `count`) | `200`, `401` | `WishlistController.index`, `WishlistService.getWishlistCards` (lọc `ACTIVE` & `VISIBLE`, sort `addedAt DESC`). |
| `POST /api/v1/wishlist/toggle/{productId}` | Thêm/bỏ yêu thích 1 sản phẩm | Authenticated | Path `productId` | `WishlistToggleResponse` (`liked`, `count`) | `200`, `400`, `401`, `404` | `WishlistController.toggleItem`. |
| `DELETE /api/v1/wishlist/{productId}` | Xóa 1 sản phẩm khỏi yêu thích | Authenticated | Path `productId` | `WishlistCountResponse` (`count`) | `200`, `400`, `401` | `WishlistController.removeItem`. |
| `DELETE /api/v1/wishlist` | Xóa toàn bộ danh sách yêu thích | Authenticated | — | `WishlistCountResponse` (`count: 0`) | `200`, `401` | `WishlistController.clearAll`. |
| `GET /api/v1/cart` | Xem giỏ hàng hiện tại | Authenticated | — | `CartResponse` (`items`, `cartCount`, `subtotal`) | `200`, `401` | `CartController.index`, `CartService`. |
| `POST /api/v1/cart/items` | Thêm biến thể vào giỏ | Authenticated | `AddToCartRequest` (`variantId`, `quantity=1`) | `CartMutationResponse` (`cartCount`, `subtotal`, `message`) | `200`, `400`, `401`, `404` | `CartController.addToCart`, `CartService.addToCart`. Yêu cầu `quantity > 0`, SKU `ACTIVE` và `stockQuantity > 0`. Nếu trùng SKU thì cộng dồn và **tự kẹp tối đa theo `stockQuantity`** (không ném lỗi). |
| `PUT /api/v1/cart/items/{cartItemId}` | Cập nhật số lượng dòng giỏ | Authenticated | `UpdateCartItemRequest` (`quantity`) | `CartMutationResponse` (`cartCount`, `subtotal`, `itemQuantity`) | `200`, `400`, `401`, `403`, `404` | `CartController.updateQuantity`. Nếu `quantity <= 0` thì xóa dòng; nếu vượt tồn thì tự kẹp theo `stockQuantity`. |
| `DELETE /api/v1/cart/items/{cartItemId}` | Xóa 1 dòng giỏ hàng | Authenticated | Path `cartItemId` | `CartMutationResponse` | `200`, `401`, `403`, `404` | `CartController.removeItem`. |
| `DELETE /api/v1/cart` | Xóa toàn bộ giỏ hàng | Authenticated | — | `CartMutationResponse` (`cartCount: 0`, `subtotal: 0`) | `200`, `401` | `CartController.clearCart`. |

---

### Module 5: Checkout, Thanh toán & Đơn hàng khách (`/api/v1/checkout`, `/api/v1/orders`)

| Method & URL mới | Chức năng / Người gọi | Quyền | Request DTO / Params | Response DTO | HTTP Codes | Nguồn Java & Ghi chú hành vi |
|---|---|---|---|---|---|---|
| `GET /api/v1/checkout/preview` | Dữ liệu trang Checkout (mua từ giỏ hoặc mua ngay) | Authenticated | `variantId?`, `productId?`, `quantity=1` | `CheckoutPreviewResponse` | `200`, `400` (giỏ rỗng / hết hàng), `401` | `CheckoutController.index` (`GET /checkout`). Nếu chỉ có `productId`, chọn biến thể `ACTIVE` còn hàng đầu tiên. **Giữ hành vi gốc:** `CheckoutController` trả `shippingFee = 30000` cố định (không freeship ở 1 triệu). Trả kèm thông tin VietQR (không chứa secret), sổ địa chỉ và `availableCoupons` (kèm cờ `eligible`, `ineligibleReason`, `estimatedDiscount`). |
| `POST /api/v1/checkout/apply-coupon` | Tính thử giảm giá & tổng tiền khi chọn mã **[Đề xuất mới]** | Authenticated | `ApplyCouponPreviewRequest` (`couponCode`, `buyNowVariantId?`, `buyNowQuantity?`) | `CouponPreviewResponse` | `200`, `400`, `401` | Tách từ logic client/server trong `CheckoutController.buildCouponOptions` + `OrderService.validateCoupon` + `Order.recalculateTotal` (giữ `shippingFee = 30000` tại Checkout). |
| `POST /api/v1/orders` | Đặt hàng (từ giỏ hoặc mua ngay) | Authenticated | `PlaceOrderRequest` (kèm optional header `Idempotency-Key` **[Đề xuất mới]**) | `PlaceOrderResponse` (`orderId`, `orderCode`, `status`, `paymentMethod`, `paymentStatus`, `subtotal`, `discountAmount`, `shippingFee`, `totalAmount`, `paymentRedirectUrl?`, `bankQrUrl?`) | `201`, `400`, `401`, `409` (tranh chấp tồn kho / hết hàng) | `CheckoutController.placeOrder` (`POST /checkout`). **Server tự đọc lại giá, tồn, trạng thái SKU, coupon và tính tổng.** **Giữ hành vi gốc:** (1) Luồng web checkout dùng `shippingFee = 30000` cố định theo `CheckoutController` (trong khi `OrderService.calculateShippingFee` có logic freeship `>= 1,000,000đ` cho đường gọi service riêng — không tự hợp nhất); (2) Trừ tồn với optimistic lock (`version`), ghi `StockHistory(SALE)`, tăng `coupon.usedCount`, xóa giỏ nếu `!buyNow`, gửi webhook n8n `ORDER_CREATED`; (3) Nếu `E_WALLET`, trả trạng thái `PENDING`/`UNPAID` để FE chuyển sang `/checkout/payment/{orderId}`. |
| `GET /api/v1/checkout/payment/{orderId}` | Lấy thông tin cổng Ví điện tử mô phỏng & thời gian còn lại | Authenticated (chủ đơn) | Path `orderId` | `WalletPaymentSessionResponse` (`orderId`, `orderCode`, `totalAmount`, `remainingSeconds`, `expireMinutes: 10`, `status`, `paymentStatus`) | `200`, `400` (sai trạng thái/hết hạn), `401`, `403`, `404` | `CheckoutController.paymentGateway`. Yêu cầu `E_WALLET && UNPAID && PENDING`. Hạn 10 phút từ `createdAt`; nếu `remainingSeconds <= 0` khi mở, server tự gọi `failOnlinePayment` và báo hết hạn. |
| `POST /api/v1/checkout/payment/{orderId}/success` | Mô phỏng thanh toán ví điện tử thành công | Authenticated (chủ đơn) | Path `orderId` | `OrderDetailResponse` | `200`, `400`, `401`, `403`, `404` | `CheckoutController.paymentSuccess` → `OrderService.confirmOnlinePayment`. Ghi `PAID`, `paidAt = now()`, chuyển `PENDING → CONFIRMED`, gửi webhook n8n `ORDER_STATUS_UPDATED`. *(Đề xuất bổ sung kiểm tra quá hạn 10 phút tại API này).* |
| `POST /api/v1/checkout/payment/{orderId}/fail` | Mô phỏng thanh toán ví điện tử thất bại | Authenticated (chủ đơn) | Path `orderId` | `OrderDetailResponse` | `200`, `400`, `401`, `403`, `404` | `CheckoutController.paymentFail` → `OrderService.failOnlinePayment`. Ghi `FAILED`, hủy đơn nếu còn `PENDING`, hoàn kho (`CANCELLED_ORDER`) và hoàn lượt coupon. |
| `GET /api/v1/orders` | Danh sách đơn hàng của tôi | Authenticated | `status=all` (`all`, `pending`, `confirmed`, `shipping`, `completed`, `cancelled`) | `CustomerOrdersResponse` (`orders`, `totalCount`, `tabCounts`) | `200`, `401` | `OrderController.list` (`GET /orders`). Tab `confirmed` gồm `CONFIRMED, PROCESSING`; tab `completed` gồm `COMPLETED, DELIVERED`. |
| `GET /api/v1/orders/{id}` | Chi tiết đơn hàng của tôi | Authenticated (chủ đơn) | Path `id` | `OrderDetailResponse` | `200`, `401`, `403`, `404` | `OrderController.detail` (`GET /orders/{id}`). |
| `POST /api/v1/orders/{id}/cancel` | Khách tự hủy đơn khi còn `PENDING` | Authenticated (chủ đơn) | `CancelOrderRequest` (`reason?`, mặc định `"Khách hàng tự hủy đơn"`) | `OrderDetailResponse` | `200`, `400` (không còn `PENDING`), `401`, `403`, `404` | `OrderController.cancelOrder` → `OrderService.cancelByCustomer`. Hoàn kho (`CANCELLED_ORDER`, `performedBy = null`), hoàn lượt coupon nếu `usedCount > 0`, đổi `E_WALLET` chưa trả thành `FAILED`. *(Lưu ý gốc: không gọi n8n webhook).* |

---

### Module 6: Quản trị Danh mục, Sản phẩm, Biến thể & Kho hàng (`/api/v1/admin/categories`, `/products`, `/inventory`)

| Method & URL mới | Chức năng / Người gọi | Quyền | Request DTO / Params | Response DTO | HTTP Codes | Nguồn Java & Ghi chú hành vi |
|---|---|---|---|---|---|---|
| `GET /api/v1/admin/categories` | Danh sách danh mục + KPI | STAFF+ | `page=1`, `pageSize=10`, `keyword?`, `status?` | `AdminCategoriesResponse` (`paged`, `counts`) | `200`, `401`, `403` | `AdminCategoryController.list`. Sắp xếp `id DESC`. |
| `POST /api/v1/admin/categories` | Tạo danh mục mới | STAFF+ | `CategoryUpsertRequest` (`name`, `status=VISIBLE`) | `AdminCategoryDto` | `201`, `400`, `401`, `403`, `409` | `AdminCategoryController.create`, `AdminCategoryService`. Trim tên, chặn trống & trùng không phân biệt hoa thường. |
| `PUT /api/v1/admin/categories/{id}` | Sửa danh mục | STAFF+ | `CategoryUpsertRequest` | `AdminCategoryDto` | `200`, `400`, `401`, `403`, `404`, `409` | `AdminCategoryController.edit`. Nếu đổi sang `HIDDEN`: cascade toàn bộ SP thuộc nhóm sang `INACTIVE` + xóa vector theo danh mục. Đổi sang `VISIBLE`: gọi reindex vector, **không** tự bật lại SP cũ. |
| `PATCH /api/v1/admin/categories/{id}/hide` | Ẩn danh mục (cascade ẩn SP + xóa vector) | STAFF+ | Path `id` | `AdminCategoryDto` | `200`, `401`, `403`, `404` | `AdminCategoryController.hide`. |
| `PATCH /api/v1/admin/categories/{id}/show` | Hiện lại danh mục (không tự bật SP cũ) | STAFF+ | Path `id` | `AdminCategoryDto` | `200`, `401`, `403`, `404` | `AdminCategoryController.show`. |
| `DELETE /api/v1/admin/categories/{id}` | Xóa danh mục (chỉ khi không có SP) | STAFF+ | Path `id` | `MessageResponse` | `200`, `400`/`409` (còn SP), `401`, `403`, `404` | `AdminCategoryController.delete`. |
| `GET /api/v1/admin/products` | Danh sách sản phẩm quản trị + KPI tồn | STAFF+ | `page=1`, `pageSize=10`, `keyword?`, `categoryId?`, `status?`, `stock?` (`LOW`, `OUT`, `AVAILABLE`) | `AdminProductsResponse` | `200`, `401`, `403` | `AdminProductController.list`. **Lưu ý khác biệt ngưỡng tồn gốc:** bộ lọc `stock` dùng `OUT` (`==0`), `LOW` (`1..4`), `AVAILABLE` (`>=5`), nhưng KPI `lowStockCount` trên trang sản phẩm đếm `stock < 5` (gồm cả `0`). |
| `GET /api/v1/admin/products/form-meta` | Danh mục + danh sách size/màu chuẩn cho form **[Đề xuất mới]** | STAFF+ | `mode=create\|edit` | `ProductFormMetaResponse` | `200`, `401`, `403` | `AdminProductController.createForm` / `editForm` (`STANDARD_SIZES`, `STANDARD_COLORS`). |
| `GET /api/v1/admin/products/{id}` | Chi tiết sản phẩm để sửa (kèm ma trận biến thể) | STAFF+ | Path `id` | `AdminProductDetailResponse` | `200`, `401`, `403`, `404` | `AdminProductController.editForm`. |
| `POST /api/v1/admin/products` | Tạo sản phẩm & sinh biến thể theo ma trận | STAFF+ | `multipart/form-data` hoặc JSON `CreateProductRequest` (`image?` file, `imageUrl?`, `name`, `categoryId`, `gender`, `price`, `salePrice?`, `description`, `sizes[]`, `colors[]`, `selectedVariants[]`, `stockQuantity=0`) | `AdminProductMutationResponse` | `201`, `400`, `401`, `403` | `AdminProductController.create` / `createJson`. Danh mục phải `VISIBLE`. Giá gốc `>0` & chia hết `1000`; giá sale (nếu nhập) `>=0`, `<=price`, chia hết `1000` (trống → gán bằng `price`). Ưu tiên file upload Cloudinary → `imageUrl`. Sinh SKU `PRD-{id:05d}-{seq:03d}` cho các cặp `SIZE___COLOR` được chọn, tồn đầu `max(0, stockQuantity)`. |
| `PUT /api/v1/admin/products/{id}` | Cập nhật sản phẩm & ma trận biến thể | STAFF+ | `multipart/form-data` hoặc JSON `UpdateProductRequest` | `AdminProductMutationResponse` | `200`, `400`, `401`, `403`, `404` | `AdminProductController.update` / `updateJson`. **Giữ nguyên hành vi ma trận:** cặp cũ được chọn giữ nguyên `id/sku/stockQuantity` (bật lại `ACTIVE` nếu đang `INACTIVE`); cặp cũ bỏ chọn → soft-deactivate `INACTIVE`; cặp mới hoàn toàn → sinh SKU nối tiếp `maxIndex + 1`, tồn ban đầu `0`. |
| `PATCH /api/v1/admin/products/{id}/toggle-status` | Bật/tắt trạng thái bán (`ACTIVE ↔ INACTIVE`) | STAFF+ | Path `id` | `AdminProductDto` | `200`, `400` (danh mục đang `HIDDEN`), `401`, `403`, `404` | `AdminProductController.toggleStatus`. |
| `DELETE /api/v1/admin/products/{id}` | Xóa sản phẩm (chặn nếu đã có trong đơn hàng) | STAFF+ | Path `id` | `MessageResponse` | `200`, `400`/`409` (đã có `order_item`), `401`, `403`, `404` | `AdminProductController.delete`. Xóa wishlist, cart, stock_history liên quan rồi xóa product & gỡ vector. |
| `GET /api/v1/admin/inventory` | Danh sách tồn kho theo SKU + KPI kho | STAFF+ | `page=1`, `pageSize=10`, `keyword?`, `categoryId?`, `stockStatus=ALL` (`ALL`, `OUT`, `LOW`, `AVAILABLE`) | `AdminInventoryResponse` | `200`, `401`, `403` | `AdminInventoryController.list` (tab `stock`), `InventoryService`. Ngưỡng kho: `OUT` (`0`), `LOW` (`1..4`, không gồm 0), `AVAILABLE` (`>=5`). |
| `POST /api/v1/admin/inventory/import` | Lập phiếu nhập kho (nhiều SKU cùng mã phiếu) | STAFF+ | `ImportStockRequest` (`supplier?`, `reason?`, `items[{variantId, quantity, importPrice?}]`) | `StockReceiptResponse` (`receiptCode`, `itemsCount`, `message`) | `201`, `400`, `401`, `403`, `404` | `AdminInventoryController.importStock`, `InventoryService.importStockReceipt`. Sinh mã `PN-yyyyMMdd-000N`; mỗi dòng `quantity > 0`, `importPrice >= 0`; cộng tồn và ghi `StockHistory(IMPORT)`. Toàn bộ phiếu chạy trong 1 transaction. |
| `POST /api/v1/admin/inventory/audit` | Lập phiếu kiểm kê / điều chỉnh tồn thực tế | STAFF+ | `AuditStockRequest` (`reason?`, `items[{variantId, actualStock, itemReason?}]`) | `StockAuditResponse` (`auditCode`, `totalDiff`, `changedItemCount`, `message`) | `201`, `400`, `401`, `403`, `404` | `AdminInventoryController.auditStock`, `InventoryService.auditStockReceipt`. Sinh mã `PKK-yyyyMMdd-000N`; cấm trùng `variantId` trong 1 phiếu; `actualStock >= 0`; ghi `StockHistory(ADJUSTMENT, diff = actual - system)` cho từng dòng. *(Lưu ý: mã Java `InventoryService` ghi cả dòng `diff == 0`; xem mục Giả định).* |
| `GET /api/v1/admin/inventory/history` | Tab lịch sử biến động kho (phân trang + bộ lọc) | STAFF+ | `page=1`, `pageSize=10`, `keyword?`, `startDate?`, `endDate?`, `movementType=ALL`, `performer=ALL` (`ALL`, `SYSTEM`, `userProfileId` hoặc chuỗi tìm tên/email) | `PagedResponse<StockHistoryItemDto>` | `200`, `401`, `403` | `AdminInventoryController.list` (tab `history`), `InventoryService.searchHistory`. |
| `GET /api/v1/admin/inventory/variants/{variantId}/history` | Lịch sử kho nhanh của 1 biến thể | STAFF+ | Path `variantId` | `List<StockHistoryItemDto>` | `200`, `401`, `403`, `404` | `AdminInventoryController.getVariantHistory` (`GET /admin/inventory/api/history/{variantId}`). Sắp xếp `createdAt DESC`. |

---

### Module 7: Quản trị Đơn hàng, Mã giảm giá, Người dùng & Cài đặt (`/api/v1/admin/orders`, `/coupons`, `/users`, `/settings`)

| Method & URL mới | Chức năng / Người gọi | Quyền | Request DTO / Params | Response DTO | HTTP Codes | Nguồn Java & Ghi chú hành vi |
|---|---|---|---|---|---|---|
| `GET /api/v1/admin/orders` | Danh sách đơn hàng quản trị + bộ đếm trạng thái | STAFF+ | `q?`, `status?`, `payment?`, `from?` (`YYYY-MM-DD`), `to?` (`YYYY-MM-DD`), `page=1`, `pageSize=20` | `AdminOrdersResponse` (`orders`, `counts`) | `200`, `401`, `403` | `AdminOrderController.list`. |
| `GET /api/v1/admin/orders/{id}` | Chi tiết đơn hàng quản trị + cờ thao tác hợp lệ | STAFF+ | Path `id` | `AdminOrderDetailResponse` (`order`, `actions{canConfirm, canShip, canComplete, canCancel, canMarkBankPaid, canMarkCodPaid}`) | `200`, `401`, `403`, `404` | `AdminOrderController.detail`. |
| `PATCH /api/v1/admin/orders/{id}/status` | Chuyển trạng thái đơn hoặc hủy đơn quản trị | STAFF+ | `UpdateOrderStatusRequest` (`status`, `cancelReason?`) | `AdminOrderDetailResponse` | `200`, `400`, `401`, `403`, `404` | `AdminOrderController.updateStatus` → `OrderService.updateStatus`. Chỉ cho đi tuyến tính `PENDING → CONFIRMED → SHIPPING → COMPLETED` từng bước; hủy chỉ khi `PENDING` hoặc `CONFIRMED` (lý do mặc định `"Admin hủy đơn"`). Gửi lại cùng trạng thái là idempotent. Khi sang `COMPLETED` tự đánh dấu `PAID` nếu đang chưa trả. Gọi webhook n8n `ORDER_STATUS_UPDATED`. |
| `POST /api/v1/admin/orders/{id}/mark-bank-paid` | Xác nhận đã nhận chuyển khoản ngân hàng | STAFF+ | Path `id` | `AdminOrderDetailResponse` | `200`, `400`, `401`, `403`, `404` | `AdminOrderController.markBankPaid` → `OrderService.confirmBankTransferPaid`. Yêu cầu `BANK_TRANSFER` & chưa hủy; ghi `PAID` + `paidAt`; nếu còn `PENDING` tự chuyển `CONFIRMED`. Gọi webhook n8n. |
| `POST /api/v1/admin/orders/{id}/mark-cod-paid` | Xác nhận đã thu tiền COD | STAFF+ | Path `id` | `AdminOrderDetailResponse` | `200`, `400`, `401`, `403`, `404` | `AdminOrderController.markCodPaid` → `OrderService.confirmCodCollected`. Yêu cầu `COD` & chưa hủy; ghi `PAID` + `paidAt` (không đổi `OrderStatus`). Gọi webhook n8n. |
| `GET /api/v1/admin/coupons` | Danh sách toàn bộ coupon + KPI sử dụng | STAFF+ | `tab=all`, `keyword?`, `type?`, `target?`, `categoryId?` | `AdminCouponsResponse` (`coupons`, `stats`) | `200`, `401`, `403` | `AdminCouponController.list`. Trả kèm `computedStatus` (`PAUSED`/`UPCOMING`/`EXPIRED`/`ACTIVE`) và thống kê `totalDiscountAmount`, `totalRevenueGenerated` từ `orders`. |
| `POST /api/v1/admin/coupons` | Tạo mã giảm giá mới | STAFF+ | `CreateCouponRequest` | `AdminCouponDto` | `201`, `400`, `401`, `403`, `409` | `AdminCouponController.create`. Chặn trùng `code` (không phân biệt hoa thường), chặn `endDate < startDate`, `code` tự uppercase, `maxDiscount` chỉ lưu khi `PERCENT`, `quantity >= 1`, `perUserLimit >= 1`. |
| `PUT /api/v1/admin/coupons/{id}` | Sửa mã giảm giá (không đổi `code`) | STAFF+ | `UpdateCouponRequest` | `AdminCouponDto` | `200`, `400`, `401`, `403`, `404` | `AdminCouponController.edit`. `quantity` bị ép `>= usedCount`. |
| `PATCH /api/v1/admin/coupons/{id}/toggle-status` | Tạm dừng / Bật lại mã (`ACTIVE ↔ PAUSED`) | STAFF+ | Path `id` | `AdminCouponDto` | `200`, `401`, `403`, `404` | `AdminCouponController.toggleStatus`. |
| `DELETE /api/v1/admin/coupons/{id}` | Xóa hoặc vô hiệu hóa mã | STAFF+ | Path `id` | `DeleteCouponResponse` (`action: "DELETED" \| "DISABLED"`, `message`) | `200`, `401`, `403`, `404` | `AdminCouponController.delete`. **Giữ hành vi gốc:** `usedCount == 0` → xóa cứng (`DELETED`); `usedCount > 0` → đổi `status = DISABLED` (`DISABLED`). |
| `GET /api/v1/admin/coupons/export` | Xuất Excel danh sách mã giảm giá | STAFF+ | — | Binary `.xlsx` | `200`, `401`, `403` | `AdminCouponController.exportExcel`, `CouponExcelExportService` (1 sheet, 16 cột + dòng tổng). |
| `GET /api/v1/admin/users` | Danh sách tài khoản + KPI phân quyền | **ADMIN** | `keyword?`, `role?`, `status?`, `emailVerified?`, `sortDir=asc`, `page=1`, `pageSize=10` | `AdminUsersResponse` (`paged`, `stats`) | `200`, `401`, `403` | `AdminUserController.list` (`/admin/users`, `/admin/accounts`). `STAFF` gọi bị `403`. `keyword` tìm theo `email` hoặc đúng `id` số. |
| `POST /api/v1/admin/users` | Tạo tài khoản nội bộ / khách hàng | **ADMIN** | `CreateAdminUserRequest` (`email`, `password`, `role`, `status`, `emailVerified`) | `AdminUserDto` | `201`, `400`, `401`, `403`, `409` | `AdminUserController.create`, `AccountForm`. Email cho phép mọi domain; password kiểm tra không rỗng (khớp gốc). |
| `POST /api/v1/admin/users/{id}/reset-password` | Reset mật khẩu về mặc định gốc | **ADMIN** | Path `id` | `ResetUserPasswordResponse` (`message`, `defaultPassword: "FashionShop@123"`) | `200`, `400` (tự reset), `401`, `403`, `404` | `AdminUserController.resetPassword`. **Giữ hành vi gốc:** reset về `FashionShop@123` (`DEFAULT_RESET_PASSWORD`), chặn tự reset. |
| `PATCH /api/v1/admin/users/{id}/toggle-status` | Khóa / Mở khóa tài khoản (`ACTIVE ↔ BANNED`) | **ADMIN** | Path `id` | `AdminUserDto` | `200`, `400`, `401`, `403`, `404` | `AdminUserController.toggleStatus`. Chặn: tự khóa, khóa `ADMIN` đang hoạt động cuối cùng, khóa tài khoản đang có đơn `PENDING`/`CONFIRMED`/`SHIPPING`. |
| `PATCH /api/v1/admin/users/{id}/role` | Đổi vai trò tài khoản | **ADMIN** | `UpdateUserRoleRequest` (`role`) | `AdminUserDto` | `200`, `400` (tự hạ quyền), `401`, `403`, `404` | `AdminUserController.updateRole`. |
| `DELETE /api/v1/admin/users/{id}` | Xóa tài khoản | **ADMIN** | Path `id` | `MessageResponse` | `200`, `400`/`409`, `401`, `403`, `404` | `AdminUserController.delete`. Chặn: tự xóa, xóa `ADMIN` duy nhất, xóa tài khoản có lịch sử đơn (`orderCount > 0`). |
| `GET /api/v1/admin/settings` | Thông tin trang trợ giúp & thiết lập | STAFF+ | — | `AdminSettingsResponse` | `200`, `401`, `403` | `AdminSettingsController.list` (hiện là trang tĩnh/hướng dẫn, không có endpoint POST). |

---

### Module 8: Dashboard, Thống kê, Báo cáo Ngày & Embeddings (`/api/v1/admin/dashboard`, `/statistics`, `/embeddings`, `/api/v1/reports`)

| Method & URL mới | Chức năng / Người gọi | Quyền | Request DTO / Params | Response DTO | HTTP Codes | Nguồn Java & Ghi chú hành vi |
|---|---|---|---|---|---|---|
| `GET /api/v1/admin/dashboard` | Dữ liệu tổng quan kinh doanh (KPI, biểu đồ giờ/7 ngày/12 tháng, pipeline, mục tiêu, đơn chờ) | STAFF+ | `date?` (`YYYY-MM-DD`), `month?` (`1..12`), `year?` (`>=2020`) | `AdminDashboardDto` | `200`, `401`, `403` | `AdminController.dashboard`, `AdminDashboardService`. **Lưu ý khác biệt doanh thu gốc:** KPI tháng/năm/tuần/top 5/biểu đồ 12 tháng tính tập `["COMPLETED", "DELIVERED", "SHIPPING", "PROCESSING", "CONFIRMED"]` (bỏ `PENDING`, `CANCELLED`); riêng `todayTotalRevenue` & `hourlyRevenues` tính `status != CANCELLED` (**có gồm `PENDING`**). |
| `PUT /api/v1/admin/dashboard/target` | Lưu mục tiêu doanh số & ghi chú tháng | STAFF+ | `UpdateDashboardTargetRequest` (`monthlyTarget`, `highlightNote?`, `targetMonth?`, `targetYear?`) | `DashboardTargetResponse` | `200`, `400` (tháng quá khứ), `401`, `403` | `AdminController.updateTarget`. Chặn sửa tháng quá khứ (`YearMonth < now`). |
| `POST /api/v1/admin/dashboard/quick-confirm/{id}` | Xác nhận nhanh 1 đơn `PENDING` | STAFF+ | Path `id` | `ActionMessageResponse` | `200`, `400`, `401`, `403`, `404` | `AdminController.quickConfirmOrder`. *(Lưu ý gốc: không gọi n8n webhook).* |
| `POST /api/v1/admin/dashboard/quick-confirm-all` | Xác nhận nhanh tất cả đơn `PENDING` | STAFF+ | — | `QuickConfirmAllResponse` (`count`, `message`) | `200`, `401`, `403` | `AdminController.quickConfirmAllOrders`. |
| `POST /api/v1/admin/dashboard/quick-cancel/{id}` | Hủy nhanh 1 đơn `PENDING`/`CONFIRMED` | STAFF+ | `CancelOrderRequest` (`reason?`, mặc định `"Quản trị viên hủy đơn nhanh"`) | `ActionMessageResponse` | `200`, `400`, `401`, `403`, `404` | `AdminController.quickCancelOrder`. *(Lưu ý gốc: không gọi n8n webhook).* |
| `GET /api/v1/admin/statistics` | Báo cáo thống kê theo khoảng ngày & so kỳ trước | STAFF+ | `startDate?`, `endDate?` (mặc định đầu–cuối tháng hiện tại; nếu `end < start` ép `end = start`) | `AdminStatisticsDto` | `200`, `401`, `403` | `AdminStatisticsController.statistics`, `AdminStatisticsService`. **Tập doanh thu gốc:** `["COMPLETED", "DELIVERED", "SHIPPING", "PROCESSING", "CONFIRMED"]` (bỏ `PENDING`). Kỳ so sánh là `start.minusMonths(1)..end.minusMonths(1)`. Gom cột: `<=10` ngày theo từng ngày, `>10` ngày theo cụm 7 ngày. Ngưỡng tồn cảnh báo ở đây là `<= 5` (`totalLowStockCount`: `1..5`). |
| `GET /api/v1/admin/statistics/export` | Xuất Excel báo cáo thống kê (3 sheet) | STAFF+ | `startDate?`, `endDate?` | Binary `.xlsx` | `200`, `401`, `403` | `AdminStatisticsController.exportExcel`, `StatisticsExcelExportService`. |
| `POST /api/v1/admin/embeddings/rebuild` | Tạo lại toàn bộ vector `pgvector` cho sản phẩm | STAFF+ | `force=true` | `EmbeddingRebuildResponse` (`indexedCount`, `message`) | `200`, `401`, `403`, `503` (Ollama tắt) | `ProductSearchController.rebuild` (`GET /admin/embeddings/rebuild` trong Java; đổi sang `POST` cho chuẩn REST tác vụ ghi). |
| `GET /api/v1/reports/daily-sales` | Báo cáo bán hàng ngày (dùng cho n8n 22h & Admin) | `X-Api-Key` (`API_KEYS__N8N_REPORTS`) **hoặc** JWT `STAFF`/`ADMIN` *(key rỗng chỉ cho phép ở `Development`)* | `date?` (`YYYY-MM-DD`, mặc định hôm nay) | `DailySalesReportResponse` | `200`, `400`, `401`, `403` | `ReportApiController.getDailySales`, `DailyReportService`. **Tập doanh thu gốc:** `["PENDING", "CONFIRMED", "SHIPPING", "COMPLETED"]` (**có gồm `PENDING`**, bỏ `CANCELLED`). Theo dõi `overduePendingOrders` (>2 giờ), `urgentStockItems` (`<=5`, limit 8), `slowMovingItems` (`stock >= 20`, 0 đơn không hủy 7 ngày, limit 5), trả kèm `aiContext`. |
| `POST /api/v1/reports/daily-pdf` | Sinh file PDF báo cáo ngày (A4 + biểu đồ + nhận xét AI) | `X-Api-Key` **hoặc** JWT `STAFF`/`ADMIN` | `DailyPdfRequest` (`date?`, `aiAnalysis?`) | Binary `application/pdf` (`attachment`) | `200`, `400`, `401`, `403` | `ReportApiController.generateDailyPdfPost`. Nếu `aiAnalysis` trống tự gọi Gemini (lỗi thì bỏ qua). |
| `GET /api/v1/reports/daily-pdf` | Xem trực tiếp PDF báo cáo ngày trên trình duyệt | `X-Api-Key` **hoặc** JWT `STAFF`/`ADMIN` | `date?`, `aiAnalysis?` | Binary `application/pdf` (`inline`) | `200`, `400`, `401`, `403` | `ReportApiController.generateDailyPdfGet`. |
| `POST /api/v1/reports/ai-analysis` | Sinh đoạn phân tích kinh doanh bằng AI Gemini | `X-Api-Key` **hoặc** JWT `STAFF`/`ADMIN` | `DailyPdfRequest` (`date?`) | `DailyAiAnalysisResponse` (`reportDate`, `aiAnalysis`) | `200`, `400`, `401`, `403`, `503` | `ReportApiController.generateAiAnalysis`. |

---

### Module 9: Trợ lý AI Chatbot (`/api/v1/chatbot`)

| Method & URL mới | Chức năng / Người gọi | Quyền | Request DTO / Params | Response DTO | HTTP Codes | Nguồn Java & Ghi chú hành vi |
|---|---|---|---|---|---|---|
| `POST /api/v1/chatbot/stream` | Gửi câu hỏi tư vấn thời trang & nhận luồng chữ trực tiếp | Public | `ChatbotStreamRequest` (`message`, `productId?`, `history?`) | `text/plain; charset=utf-8` (chunked text stream, **không** SSE framing) | `200` | `ChatbotController.stream`, `ChatbotService`, `ChatbotContextAnalyzer`. Cắt `message` ở **500 ký tự** (trống → trả `"Bạn muốn hỏi gì về sản phẩm nào ạ?"`), giữ tối đa **6 lượt** `history`, mỗi lượt tối đa **400 ký tự** (vào prompt cắt 350 ký tự). Pipeline 3 tầng: (1) Hỏi trực tiếp `productId`, (2) Rule-based (chào, coupon, lọc giá 5–7 món, sale, tồn, chính sách), (3) RAG vector (`max-distance` 0.6 ở service / 0.8 ở chatbot, tối đa 5 SP) + Gemini/Ollama + fallback thông minh. |
| `GET /api/v1/chatbot/products/{id}` | Lấy thẻ tóm tắt sản phẩm hiển thị trong khung chat | Public | Path `id` | `ChatbotProductSummaryDto` | `200`, `404` | `ChatbotController.getProductSummary` (`GET /api/chatbot/product/{id}`). |

---

### Module 10: API phục vụ MCP Server & Sự kiện n8n (`/api/v1/mcp/...`) **[Đề xuất mới]**

> Bản Java cũ để `mcp-server/index.js` truy vấn trực tiếp MariaDB bằng tài khoản `fashionshop_mcp`. Khi chuyển sang .NET 10 + PostgreSQL, đề xuất MCP gọi qua nhóm API nội bộ (xác thực `X-Api-Key` tách quyền đọc báo cáo khỏi quyền tạo coupon) để tái sử dụng validation và không lộ schema DB.

| Method & URL mới | Tool MCP tương ứng | Quyền | Request Params / Body | Response DTO | HTTP Codes | Nguồn `mcp-server/index.js` & Ghi chú hành vi |
|---|---|---|---|---|---|---|
| `GET /api/v1/mcp/low-stock` | `check_low_stock` | Service (Read) | `threshold=5` (`0..1000`) | `McpLowStockResponse` | `200`, `400`, `401` | Lọc `pv.stock_quantity <= threshold AND pv.status='ACTIVE' AND p.status='ACTIVE'`, `LIMIT 100`. *(Khác màn hình kho: gồm cả `stock == 5`).* |
| `GET /api/v1/mcp/revenue-summary` | `get_revenue_summary` | Service (Read) | `days=7` (`1..365`) | `McpRevenueSummaryResponse` | `200`, `400`, `401` | **Tập doanh thu gốc của MCP:** **CHỈ tính `status = 'COMPLETED'`** cho `completedRevenue`, `completedOrders`, `averageOrderValue`; kèm `statusBreakdown` cho mọi trạng thái. |
| `POST /api/v1/mcp/coupons` | `create_promotional_coupon` | Service (CouponWrite) | `McpCreateCouponRequest` | `McpCreateCouponResponse` | `201`, `400`, `401`, `409` | `code` regex `^[A-Z0-9_-]{3,20}$`, `name` 3–150, `discountType` chỉ `PERCENT` (1–50%) hoặc `FIXED_AMOUNT` (1–2.000.000đ), `quantity` 1–10.000, `durationDays` 1–365. |
| `GET /api/v1/mcp/products/search` | `search_products` | Service (Read) | `keyword=""`, `status=ALL`, `limit=10` (`1..50`) | `McpProductsResponse` | `200`, `400`, `401` | Tìm theo tên SP hoặc danh mục; trả kèm `totalStockQuantity`, `variantCount`, `createdAt`. |
| `GET /api/v1/mcp/products/latest` | `get_latest_products` | Service (Read) | `days?` (`1..365`), `status=ALL`, `limit=10` (`1..50`) | `McpLatestProductsResponse` | `200`, `400`, `401` | Sắp theo `createdAt DESC, id DESC`. |
| `GET /api/v1/mcp/recent-sales` | `get_recent_sales` | Service (Read) | `days=30` (`1..365`), `limit=20` (`1..100`), `status=EXCLUDE_CANCELLED` | `McpRecentSalesResponse` | `200`, `400`, `401` | Trả `recentSales` & `topSellingProducts` (top 10). **Giữ đúng hợp đồng MCP gốc:** không trả riêng trường `shippingFee`. |
| `GET /api/v1/mcp/stock-history` | `get_stock_history` | Service (Read) | `type=IMPORT_AND_AUDIT`, `days=30`, `keyword=""`, `limit=20` (`1..100`) | `McpStockHistoryResponse` | `200`, `400`, `401` | Kèm `performedByName`, `performedByEmail`, `performedByRole`, `receiptCode`, `orderCode`. |

---

## 3. Danh sách DTO dùng chung (Request & Response)

> **Quy tắc bắt buộc:** Không trả trực tiếp EF Core Entity hoặc navigation property. Mọi DTO dùng tên JSON `camelCase`. Các kiểu tiền dùng `number` (JSON) / `decimal` (C#).

### 3.1. DTO Dùng chung & Xác thực

```ts
// Response chung
interface MessageResponse { message: string; }
interface ActionMessageResponse { success: boolean; message: string; }
interface HealthResponse { status: 'OK' | 'DEGRADED'; databaseConnected: boolean; timestamp: string; }

// Auth (JWT Bearer trong RAM + Refresh Token chỉ đi qua HttpOnly Cookie Path=/api/v1/auth/token)
interface LoginRequest {
  credential: string; // Required: Email hoặc SĐT (strip [\s.-])
  password: string;   // Required
}
interface LoginResponse {
  tokenType: 'Bearer';
  accessToken: string;      // FE chỉ giữ trong RAM (không lưu localStorage); Refresh Token đi qua Set-Cookie HttpOnly
  expiresInSeconds: number; // VD: 1800 (30 phút)
  accountId: number;
  profileId: number;
  email: string;
  fullName: string;
  role: 'ADMIN' | 'STAFF' | 'CUSTOMER';
  redirectPath: string; // ADMIN/STAFF -> "/admin/dashboard", CUSTOMER -> "/"
  message: string;
}
interface RefreshTokenResponse {
  tokenType: 'Bearer';
  accessToken: string;      // Refresh Token mới đi qua Set-Cookie HttpOnly (rotation)
  expiresInSeconds: number;
}
interface CurrentUserResponse {
  authenticated: boolean;
  accountId?: number;
  profileId?: number;
  email?: string;
  fullName?: string;
  role?: 'ADMIN' | 'STAFF' | 'CUSTOMER';
  cartCount: number;
  wishlistCount: number;
}

// Register OTP (giữ đúng validation dto/RegisterForm.java)
interface RegisterSendOtpRequest {
  fullName: string;        // Required, 2..100, regex ^[\p{L}\s.'-]+$
  email: string;           // Required, <=150, chỉ @gmail.com, không ".."
  phoneNumber: string;     // Required, regex ^(\+84|0)[35789]([\s.-]?[0-9]){8}$
  password: string;        // Required, 6..50, regex ^\S+$
  confirmPassword: string; // Required, khớp password
  termsAccepted: boolean;  // Required, phải === true
}
interface RegisterSendOtpResponse { email: string; message: string; expiresInSeconds: 300; }
interface VerifyOtpRequest { email: string; otp: string; /* 6 chữ số hoặc "111111" demo */ }
interface VerifyOtpResponse { success: boolean; message: string; expired?: boolean; }
interface ResendOtpRequest { email: string; }

// Forgot Password OTP
interface ForgotPasswordSendOtpRequest { credential: string; /* Email (mọi domain) hoặc SĐT */ }
interface ForgotPasswordSendOtpResponse { email: string; maskedCredential: string; message: string; }
interface ResetPasswordRequest {
  email: string;
  otp: string;             // Kiểm tra lại mã (chấp nhận "111111" demo)
  newPassword: string;     // Required, >= 8 ký tự (khớp AccountService.resetPasswordWithOtp)
  confirmPassword: string; // Khớp newPassword
}
```

### 3.2. DTO Hồ sơ & Sổ địa chỉ

```ts
interface ShippingAddressDto {
  id: number;
  recipientName: string;
  recipientPhone: string;
  address: string;
  defaultAddress: boolean;
}
interface AccountProfileResponse {
  profileId: number;
  fullName: string;
  phoneNumber: string | null;
  birthDate: string | null;   // YYYY-MM-DD
  email: string;
  lastLoginAt: string | null;
  orderCount: number;
  processingCount: number;
  wishlistCount: number;
  defaultAddress: string | null;
  addresses: ShippingAddressDto[];
}
interface UpdateCustomerProfileRequest {
  fullName: string;  // Required, 2..100
  phone: string;     // Required, chuẩn hóa +84->0, regex ^0[35789]\d{8}$, unique
  birthDate: string; // Required, YYYY-MM-DD, tuổi 15..120
}
interface CreateAddressRequest {
  recipientName?: string;  // Tùy chọn, trống -> lấy UserProfile.fullName
  recipientPhone?: string; // Tùy chọn, trống -> lấy UserProfile.phoneNumber
  address: string;         // Required, <= 255
  defaultAddress?: boolean;
}
interface UpdateAddressRequest {
  recipientName?: string;
  recipientPhone?: string;
  address: string;         // Required, <= 255
  defaultAddress?: boolean;
}
interface ChangePasswordRequest {
  currentPassword: string; // Required
  newPassword: string;     // Required, >= 6 ký tự, khác currentPassword
  confirmPassword: string; // Khớp newPassword
}
interface AdminProfileResponse {
  accountId: number;
  email: string;
  role: 'ADMIN' | 'STAFF';
  status: 'ACTIVE' | 'BANNED';
  fullName: string;
  phoneNumber: string | null;
  birthDate: string | null;
  lastLoginAt: string | null;
}
interface UpdateAdminProfileRequest {
  fullName: string;      // Required, 2..100
  phoneNumber?: string;  // Tùy chọn, strip [\s.-], regex ^0[35789]\d{8}$
  birthDate?: string;    // Tùy chọn, YYYY-MM-DD, không ở tương lai
}
```

### 3.3. DTO Storefront, Sản phẩm, Yêu thích & Giỏ hàng

```ts
interface PublicCategoryDto { id: number; name: string; }
interface ColorOptionDto { name: string; hex: string; }
interface ProductCardDto {
  id: number;
  name: string;
  categoryName: string;
  imageUrl: string | null;
  price: number;
  salePrice: number | null; // null nếu !onSale
  onSale: boolean;
  discountPercent: number;  // 0..99, HALF_UP
  gender: 'MALE' | 'FEMALE' | 'UNISEX';
  colors: ColorOptionDto[];
  soldOut: boolean;
}
interface ProductVariantDto {
  id: number;
  size: string;
  color: string;
  sku: string | null;
  stockQuantity: number;
  inStock: boolean;
}
interface ProductDetailDto {
  id: number;
  name: string;
  categoryId: number;
  categoryName: string;
  description: string | null;
  imageUrl: string | null;
  imageUrls: string[];
  price: number;
  salePrice: number | null;
  onSale: boolean;
  discountPercent: number;
  currentPrice: number;
  gender: 'MALE' | 'FEMALE' | 'UNISEX';
  genderLabel: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  totalStock: number;
  soldOut: boolean;
  variants: ProductVariantDto[];
  colors: ColorOptionDto[];
  sizes: string[];
}
interface ProductDetailResponse {
  product: ProductDetailDto;
  relatedProducts: ProductCardDto[];
  isWishlisted: boolean;
}
interface ProductSearchSuggestionDto {
  id: number;
  name: string;
  categoryName: string;
  imageUrl: string | null;
  price: number;
  salePrice: number | null;
  onSale: boolean;
}
interface SaleCouponDto {
  id: number;
  code: string;
  name: string;
  description: string | null;
  discountType: 'PERCENT' | 'FIXED_AMOUNT' | 'FREESHIP';
  discountValue: number;
  maxDiscount: number | null;
  minOrderValue: number | null;
  endDate: string;
}
interface SalePageResponse {
  products: ProductCardDto[];
  totalCount: number;
  maxDiscount: number;
  coupons: SaleCouponDto[];
}

// Wishlist & Cart
interface WishlistResponse { items: ProductCardDto[]; count: number; }
interface WishlistToggleResponse { liked: boolean; count: number; }
interface WishlistCountResponse { count: number; }

interface CartItemDto {
  cartItemId: number;
  variantId: number;
  productId: number;
  productName: string;
  imageUrl: string | null;
  size: string;
  color: string;
  sku: string | null;
  unitPrice: number;        // currentPrice (salePrice nếu onSale, ngược lại price)
  originalPrice: number;
  onSale: boolean;
  quantity: number;
  stockQuantity: number;
  lineSubtotal: number;
}
interface CartResponse { items: CartItemDto[]; cartCount: number; subtotal: number; }
interface AddToCartRequest { variantId: number; quantity: number; /* > 0 */ }
interface UpdateCartItemRequest { quantity: number; /* <= 0 -> xóa dòng */ }
interface CartMutationResponse { cartCount: number; subtotal: number; itemQuantity?: number; message?: string; }
```

### 3.4. DTO Checkout, Thanh toán & Đơn hàng

> **Bảo mật dữ liệu đặt hàng (`PlaceOrderRequest`):** Client **KHÔNG** được gửi `accountId`, `userProfileId`, `role`, `unitPrice`, `subtotal`, `discountAmount`, `shippingFee`, `totalAmount`, `status`, `paymentStatus`. Server bắt buộc lấy người đặt từ claims của JWT Bearer hiện tại và tự đọc/tính lại toàn bộ giá, tồn kho, chiết khấu và tổng thanh toán từ CSDL.

```ts
interface BankTransferInfoDto {
  bankId: string;      // VD: "MB"
  bankName: string;    // VD: "MB Bank"
  bankAccount: string;
  bankHolder: string;
  bankMemo: string;
  bankQrUrl: string;   // https://img.vietqr.io/image/{bankId}-{bankAccount}-compact2.png?...
}
interface CheckoutCouponOptionDto {
  id: number;
  code: string;
  name: string;
  description: string | null;
  discountType: 'PERCENT' | 'FIXED_AMOUNT' | 'FREESHIP';
  discountValue: number;
  maxDiscount: number | null;
  minOrderValue: number | null;
  applicableCategoryName: string | null;
  eligible: boolean;
  ineligibleReason: string | null;
  estimatedDiscount: number;
}
interface CheckoutPreviewResponse {
  buyNow: boolean;
  buyNowVariantId: number | null;
  buyNowQuantity: number | null;
  buyNowProductId: number | null;
  items: CartItemDto[];
  subtotal: number;
  shippingFee: number; // 30000 cố định theo CheckoutController gốc
  grandTotal: number;
  bankInfo: BankTransferInfoDto;
  recipientName: string;
  recipientPhone: string | null;
  addresses: ShippingAddressDto[];
  availableCoupons: CheckoutCouponOptionDto[];
}
interface ApplyCouponPreviewRequest {
  couponCode: string;
  buyNowVariantId?: number | null;
  buyNowQuantity?: number | null;
}
interface CouponPreviewResponse {
  valid: boolean;
  message: string | null;
  subtotal: number;
  discountAmount: number;
  shippingFee: number; // 30000 tại Checkout
  totalAmount: number;
  bankQrUrl: string;
}
interface PlaceOrderRequest {
  recipientName: string;          // Required, <= 100
  recipientPhone: string;         // Required, regex ^\+?[0-9]{9,14}$
  addressId?: number | null;      // Chọn 1 trong 2: addressId (thuộc hồ sơ) HOẶC newAddress
  newAddress?: string | null;     // Required nếu addressId null, <= 255
  saveAsDefault?: boolean;        // Mặc định false (nếu là địa chỉ đầu tiên luôn tự thành mặc định)
  note?: string | null;           // <= 255
  paymentMethod: 'COD' | 'BANK_TRANSFER' | 'E_WALLET';
  couponCode?: string | null;     // <= 50
  buyNowVariantId?: number | null;// Có giá trị -> chế độ Mua ngay (không xóa giỏ)
  buyNowQuantity?: number | null; // >= 1 khi mua ngay
}
interface PlaceOrderResponse {
  orderId: number;
  orderCode: string;
  status: 'PENDING';
  paymentMethod: 'COD' | 'BANK_TRANSFER' | 'E_WALLET';
  paymentStatus: 'UNPAID';
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  paymentRedirectUrl: string | null; // "/checkout/payment/{orderId}" khi E_WALLET
  bankQrUrl: string | null;          // URL VietQR khi BANK_TRANSFER
}
interface WalletPaymentSessionResponse {
  orderId: number;
  orderCode: string;
  totalAmount: number;
  remainingSeconds: number;
  expireMinutes: 10;
  status: string;
  paymentStatus: string;
}
interface OrderItemDto {
  id: number;
  variantId: number | null;
  productId: number | null;
  productName: string;
  imageUrl: string | null;
  size: string;
  color: string;
  unitPrice: number;
  quantity: number;
  lineSubtotal: number;
}
interface OrderDetailResponse {
  id: number;
  orderCode: string;
  status: 'PENDING' | 'CONFIRMED' | 'SHIPPING' | 'COMPLETED' | 'CANCELLED';
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  couponCode: string | null;
  cancelReason: string | null;
  createdAt: string;
  completedAt: string | null;
  cancelledAt: string | null;
  recipientName: string;
  recipientPhone: string;
  shippingAddress: string;
  note: string | null;
  paymentMethod: 'COD' | 'BANK_TRANSFER' | 'E_WALLET';
  paymentStatus: 'UNPAID' | 'PAID' | 'FAILED';
  paidAt: string | null;
  canCancel: boolean;
  bankQrUrl: string | null;
  items: OrderItemDto[];
}
interface CustomerOrdersResponse {
  currentTab: string;
  orders: OrderDetailResponse[];
  totalCount: number;
  tabCounts: Record<string, number>;
}
interface CancelOrderRequest { reason?: string; }
```

### 3.5. DTO Quản trị (Catalog, Inventory, Orders, Coupons, Users, Dashboard, Statistics, Reports, Chatbot, MCP)

```ts
// Admin Categories
interface AdminCategoryDto { id: number; name: string; status: 'VISIBLE' | 'HIDDEN'; productCount: number; }
interface CategoryUpsertRequest { name: string; /* Required, <=100, unique */ status: 'VISIBLE' | 'HIDDEN'; }
interface AdminCategoriesResponse {
  paged: PagedResponse<AdminCategoryDto>;
  categoryCount: number;
  visibleCategoryCount: number;
  hiddenCategoryCount: number;
  totalCategorizedProducts: number;
}

// Admin Products & Variants
interface AdminProductDto {
  id: number;
  name: string;
  categoryId: number;
  categoryName: string;
  imageUrl: string | null;
  price: number;
  salePrice: number | null;
  onSale: boolean;
  gender: 'MALE' | 'FEMALE' | 'UNISEX';
  status: 'ACTIVE' | 'INACTIVE';
  totalStock: number;
  variantCount: number;
  createdAt: string;
}
interface AdminProductsResponse {
  paged: PagedResponse<AdminProductDto>;
  totalProducts: number;
  activeProducts: number;
  inactiveProducts: number;
  lowStockCount: number; // Giữ hành vi AdminProductController: đếm stock < 5 (gồm cả 0)
  outOfStockCount: number;
}
interface ProductFormMetaResponse {
  categories: AdminCategoryDto[];
  standardSizes: string[];  // ["XS","S","M","L","XL","2XL","3XL","FREESIZE"]
  standardColors: string[]; // ["Đen","Trắng","Be","Xám","Xanh navy","Xanh nhạt","Kem","Camel","Xanh denim","Nâu"]
}
interface CreateProductRequest {
  name: string;               // Required, <= 200
  categoryId: number;         // Required, category phải VISIBLE khi tạo
  gender: 'MALE' | 'FEMALE' | 'UNISEX';
  price: number;              // Required, > 0, chia hết 1000
  salePrice?: number | null;  // >= 0, <= price, chia hết 1000; null -> gán bằng price
  description: string;        // Required
  imageUrl?: string | null;   // Bắt buộc nếu không upload file `image`
  sizes: string[];            // Non-empty
  colors: string[];           // Non-empty
  selectedVariants: string[]; // Non-empty, định dạng "SIZE___COLOR"
  stockQuantity?: number;     // >= 0, mặc định 0 (chỉ áp dụng khi tạo mới)
}
interface UpdateProductRequest extends Omit<CreateProductRequest, 'stockQuantity'> {}
interface AdminProductMutationResponse {
  id: number;
  name: string;
  imageUrl: string;
  variantCount: number;
  message: string;
}

// Admin Inventory
interface InventoryVariantRowDto {
  variantId: number;
  productId: number;
  productName: string;
  categoryName: string;
  imageUrl: string | null;
  sku: string | null;
  size: string;
  color: string;
  stockQuantity: number;
  stockLevel: 'OUT' | 'LOW' | 'AVAILABLE'; // 0 | 1..4 | >=5
  status: 'ACTIVE' | 'INACTIVE';
}
interface AdminInventoryResponse {
  paged: PagedResponse<InventoryVariantRowDto>;
  totalVariants: number;
  totalStockQuantity: number;
  outOfStockCount: number; // == 0
  lowStockCount: number;   // 1..4 (không gồm 0)
  availableCount: number;  // >= 5
}
interface ImportStockItemRequest { variantId: number; quantity: number; /* > 0 */ importPrice?: number | null; /* >= 0 */ }
interface ImportStockRequest { supplier?: string; reason?: string; items: ImportStockItemRequest[]; /* non-empty */ }
interface StockReceiptResponse { receiptCode: string; itemsCount: number; message: string; }
interface AuditStockItemRequest { variantId: number; /* không trùng */ actualStock: number; /* >= 0 */ itemReason?: string; }
interface AuditStockRequest { reason?: string; items: AuditStockItemRequest[]; /* non-empty */ }
interface StockAuditResponse { auditCode: string; totalDiff: number; changedItemCount: number; message: string; }
interface StockHistoryItemDto {
  id: number;
  receiptCode: string | null;
  type: 'IMPORT' | 'SALE' | 'CANCELLED_ORDER' | 'ADJUSTMENT';
  variantId: number;
  productName: string;
  sku: string | null;
  size: string;
  color: string;
  quantityChange: number;
  stockAfter: number;
  supplier: string | null;
  importPrice: number | null;
  reason: string | null;
  orderCode: string | null;
  performedByName: string; // "Hệ thống tự động" nếu null
  performedByEmail: string | null;
  createdAt: string;
}

// Admin Orders
interface AdminOrdersResponse {
  orders: OrderDetailResponse[];
  counts: { all: number; pending: number; confirmed: number; shipping: number; completed: number; cancelled: number; };
}
interface AdminOrderDetailResponse {
  order: OrderDetailResponse;
  customerEmail: string | null;
  actions: {
    canConfirm: boolean;
    canShip: boolean;
    canComplete: boolean;
    canCancel: boolean;      // PENDING hoặc CONFIRMED
    canMarkBankPaid: boolean;
    canMarkCodPaid: boolean;
  };
}
interface UpdateOrderStatusRequest {
  status: 'PENDING' | 'CONFIRMED' | 'SHIPPING' | 'COMPLETED' | 'CANCELLED';
  cancelReason?: string;
}

// Admin Coupons
interface AdminCouponDto {
  id: number;
  code: string;
  name: string;
  description: string | null;
  discountType: 'PERCENT' | 'FIXED_AMOUNT' | 'FREESHIP';
  discountValue: number;
  maxDiscount: number | null;
  minOrderValue: number | null;
  quantity: number;
  usedCount: number;
  perUserLimit: number;
  targetCustomerType: 'ALL' | 'NEW_CUSTOMER' | 'VIP';
  applicableCategoryId: number | null;
  applicableCategoryName: string | null;
  startDate: string;
  endDate: string;
  status: string;
  computedStatus: 'ACTIVE' | 'PAUSED' | 'UPCOMING' | 'EXPIRED';
  totalDiscountAmount: number;
  totalRevenueGenerated: number;
}
interface CreateCouponRequest {
  code: string;               // Required, <=50, unique ignore-case, tự uppercase
  name: string;               // Required, <=150
  description?: string | null;
  discountType: 'PERCENT' | 'FIXED_AMOUNT' | 'FREESHIP';
  discountValue?: number;     // Mặc định 0
  maxDiscount?: number | null;// Chỉ lưu khi PERCENT
  minOrderValue?: number | null;
  quantity: number;           // >= 1
  perUserLimit?: number;      // Mặc định 1, >= 1
  targetCustomerType?: 'ALL' | 'NEW_CUSTOMER' | 'VIP';
  categoryId?: number | null;
  startDate: string;          // ISO LocalDateTime
  endDate: string;            // ISO LocalDateTime, >= startDate
}
interface UpdateCouponRequest extends Omit<CreateCouponRequest, 'code'> {}
interface AdminCouponsResponse {
  coupons: AdminCouponDto[];
  stats: {
    totalCoupons: number; activeCoupons: number; upcomingCoupons: number;
    expiredCoupons: number; pausedCoupons: number; totalUses: number;
    totalQuota: number; totalDiscountAmount: number; totalRevenueGenerated: number;
  };
}
interface DeleteCouponResponse { action: 'DELETED' | 'DISABLED'; message: string; }

// Admin Users (ADMIN only)
interface AdminUserDto {
  id: number;
  email: string;
  fullName: string | null;
  phoneNumber: string | null;
  role: 'ADMIN' | 'STAFF' | 'CUSTOMER';
  status: 'ACTIVE' | 'BANNED';
  emailVerified: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}
interface CreateAdminUserRequest {
  email: string;        // Required, @Email, <=150, unique
  password: string;     // Required, non-blank
  role: 'ADMIN' | 'STAFF' | 'CUSTOMER';
  status: 'ACTIVE' | 'BANNED';
  emailVerified: boolean;
}
interface UpdateUserRoleRequest { role: 'ADMIN' | 'STAFF' | 'CUSTOMER'; }
interface ResetUserPasswordResponse { message: string; defaultPassword: string; }
interface AdminUsersResponse {
  paged: PagedResponse<AdminUserDto>;
  stats: {
    totalAccounts: number; activeAccounts: number; bannedAccounts: number;
    adminAccounts: number; staffAccounts: number; customerAccounts: number;
  };
}

// Dashboard, Statistics, Reports, Chatbot & MCP
interface UpdateDashboardTargetRequest {
  monthlyTarget: number;
  highlightNote?: string;
  targetMonth?: number;
  targetYear?: number;
}
interface QuickConfirmAllResponse { count: number; message: string; }
interface DailyPdfRequest { date?: string; /* YYYY-MM-DD */ aiAnalysis?: string; }
interface DailyAiAnalysisResponse { reportDate: string; aiAnalysis: string; }
interface EmbeddingRebuildResponse { indexedCount: number; message: string; }

interface ChatbotTurnDto { role: 'user' | 'assistant'; content: string; /* cắt 400 ký tự */ }
interface ChatbotStreamRequest {
  message: string;           // Cắt 500 ký tự
  productId?: number | null; // ID sản phẩm đang xem (nếu ở /shop/:id)
  history?: ChatbotTurnDto[];// Tối đa 6 lượt gần nhất
}
interface ChatbotProductSummaryDto {
  id: number;
  name: string;
  categoryName: string;
  imageUrl: string | null;
  onSale: boolean;
  discountPercent: number;
  totalStock: number;
  currentPrice: number;
  currentPriceFormatted: string;
  priceFormatted?: string; // Chỉ trả khi onSale
}
```

### 3.6. DTO Phức hợp đầy đủ: Dashboard, Thống kê, Báo cáo Ngày & MCP

#### 3.6.1. `AdminDashboardDto` (đối chiếu 1:1 `AdminDashboardDto.java`)
```ts
interface DashboardTopProductDto {
  rank: number;
  productId: number;
  productName: string;
  sku: string | null;
  categoryName: string;
  imageUrl: string | null;
  soldQuantity: number;
  unitPrice: number;
  revenue: number;
  sharePercent: number;
}
interface MonthlyTargetProgressDto {
  month: number;
  year: number;
  monthLabel: string;
  targetAmount: number;
  hasTarget: boolean;
  actualRevenue: number;
  achievedPercent: number;
  achievedPercentClamped: number;
  ordersCount: number;
  statusText: string;
  badgeClass: string;
  isPastMonth: boolean;
  isCurrentMonth: boolean;
  isFutureMonth: boolean;
  canEditTarget: boolean;
}
interface PendingOrderSummaryDto {
  id: number;
  orderCode: string;
  recipientName: string;
  phone: string;
  totalAmount: number;
  paymentMethod: string;
  createdAtFormatted: string;
}
interface TodayOrderSummaryDto {
  id: number;
  orderCode: string;
  recipientName: string;
  phone: string;
  totalAmount: number;
  paymentMethod: string;
  status: string;
  statusNameVi: string;
  statusBadgeClass: string;
  hourSlot: number;
  timeFormatted: string;
  dateTimeFormatted: string;
  isPending: boolean;
}
interface PipelineStatsDto {
  totalOrders: number;
  completedCount: number;
  completedPercent: number;
  processingCount: number;
  processingPercent: number;
  shippingCount: number;
  shippingPercent: number;
  cancelledCount: number;
  cancelledPercent: number;
}
interface AdminDashboardDto {
  todayFormatted: string;
  currentFilterDate: string; // dd/MM/yyyy
  currentUserName: string;
  userRole: string;

  totalRevenue: number;
  revenueGrowthRate: number;
  revenueGrowthRateText: string;
  monthlyTarget: number;
  hasMonthlyTarget: boolean;
  targetAchievedPercent: number;
  targetAchievedPercentClamped: number;
  targetMonth: number;
  targetYear: number;
  canEditActiveTarget: boolean;

  successfulOrders: number;
  ordersGrowthRate: number;
  ordersGrowthRateText: string;
  fulfillmentRate: number;

  topProducts: DashboardTopProductDto[];
  totalTopProductsSold: number;

  chartLabels: string[];
  chartRevenues: number[];
  chartOrders: number[];
  peakMonthNote: string;

  todayPipeline: PipelineStatsDto;
  weekPipeline: PipelineStatsDto;
  monthPipeline: PipelineStatsDto;
  yearPipeline: PipelineStatsDto;
  allPipeline: PipelineStatsDto;

  totalOrdersToday: number;
  completedCount: number;
  completedPercent: number;
  processingCount: number;
  processingPercent: number;
  shippingCount: number;
  shippingPercent: number;
  cancelledCount: number;
  cancelledPercent: number;

  selectedYear: number;
  availableYears: number[];
  monthlyProgressList: MonthlyTargetProgressDto[];
  pendingOrders: PendingOrderSummaryDto[];

  hourlyLabels: string[];
  hourlyOrders: number[];
  hourlyPendingOrders: number[];
  hourlyConfirmedOrders: number[];
  hourlyRevenues: number[];

  weeklyLabels: string[];
  weeklyRevenues: number[];
  weeklyOrders: number[];

  todayPendingOrdersCount: number;
  todayConfirmedOrdersCount: number;
  todayTotalRevenue: number;
  todayOrders: TodayOrderSummaryDto[];
}
interface DashboardTargetResponse {
  monthlyTarget: number;
  highlightNote: string | null;
  targetMonth: number;
  targetYear: number;
  message: string;
}
```

#### 3.6.2. `AdminStatisticsDto` (đối chiếu 1:1 `AdminStatisticsDto.java`)
```ts
interface StatisticsKpiDto { value: number; growthRate: number; }
interface StatisticsSoldItemDetailDto {
  orderCode: string;
  productName: string;
  color: string;
  size: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  soldAt: string;
  formattedSoldDate: string;
}
interface StatisticsWeeklyDataDto {
  label: string;
  revenue: number;
  orderCount: number;
  items: StatisticsSoldItemDetailDto[];
}
interface StatisticsCategoryRevenueDto { name: string; revenue: number; share: number; }
interface StatisticsChannelRevenueDto {
  channelName: string;
  revenue: number;
  share: number;
  dotClass: string;
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  successRate: number;
}
interface StatisticsTopProductDto {
  rank: number;
  productId: number;
  productName: string;
  categoryName: string;
  soldQuantity: number;
  revenue: number;
  share: number;
  growthRate: number;
  currentStock: number;
  stockStatus: 'OUT_OF_STOCK' | 'LOW_STOCK' | 'IN_STOCK';
  stockStatusText: string;
  stockBadgeClass: string;
  recommendation: string;
}
interface StatisticsSmartInsightDto {
  type: 'SUCCESS' | 'WARNING' | 'INFO' | 'DANGER';
  badgeText: string;
  iconClass: string;
  title: string;
  description: string;
  actionLabel: string;
  actionUrl: string;
}
interface StatisticsSizeShareDto { size: string; quantity: number; share: number; }
interface StatisticsColorShareDto { color: string; quantity: number; share: number; hexColor: string; }
interface StatisticsLowStockItemDto {
  productId: number;
  productName: string;
  categoryName: string;
  currentStock: number;
  badgeClass: string;
  statusText: string;
  recommendation: string;
}
interface AdminStatisticsDto {
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  dateRangeLabel: string;
  previousMonthLabel: string;
  revenueKpi: StatisticsKpiDto;
  ordersKpi: StatisticsKpiDto;
  aovKpi: StatisticsKpiDto;
  soldProductsKpi: StatisticsKpiDto;
  weeklyData: StatisticsWeeklyDataDto[];
  bestPeriodLabel: string;
  bestPeriodShare: number;
  bestPeriodOrders: number;
  categoryRevenues: StatisticsCategoryRevenueDto[];
  channelRevenues: StatisticsChannelRevenueDto[];
  channelDonutGradient: string;
  totalRevenue: number;
  topProducts: StatisticsTopProductDto[];
  topProductsSold: number;
  topProductsRevenue: number;
  topProductsShare: number;
  smartInsights: StatisticsSmartInsightDto[];
  grossRevenue: number;
  discountAmount: number;
  netRevenue: number;
  discountRate: number;
  itemsPerOrder: number;
  sizeShares: StatisticsSizeShareDto[];
  colorShares: StatisticsColorShareDto[];
  totalLowStockCount: number;
  totalOutOfStockCount: number;
  urgentLowStockItems: StatisticsLowStockItemDto[];
}
```

#### 3.6.3. `DailySalesReportResponse` (đối chiếu 1:1 `ReportApiController.getDailySales` & `DailyReportDto.java`)
```ts
interface ReportShareItemDto { label: string; quantity: number; amount: number; percent: number; color: string; }
interface ReportTopProductRowDto {
  rank: number;
  productName: string;
  categoryName: string;
  soldQuantity: number;
  revenue: number;
  revenueShare: number;
  growthVsYesterday: number | null;
  currentStock: number;
  stockStatus: 'OUT' | 'LOW' | 'OK';
}
interface ReportStockRowDto { productName: string; categoryName: string; currentStock: number; status: string; }
interface ReportDayPointDto { label: string; revenue: number; orders: number; today: boolean; }
interface ReportInsightDto { level: 'DANGER' | 'WARNING' | 'INFO' | 'SUCCESS'; group: string; title: string; detail: string; action: string; }

interface DailySalesReportResponse {
  reportDate: string;      // dd/MM/yyyy
  reportDateIso: string;   // YYYY-MM-DD
  weekday: string;
  orderCount: number;      // validOrders (không tính CANCELLED)
  totalOrders: number;     // gồm cả CANCELLED
  soldProducts: number;
  revenue: number;         // netRevenue
  formattedRevenue: string;
  generatedAt: string;     // HH:mm:ss dd/MM/yyyy

  grossRevenue: number;
  formattedGrossRevenue: string;
  discountAmount: number;
  formattedDiscountAmount: string;
  discountRate: number;
  averageOrderValue: number;
  formattedAov: string;
  itemsPerOrder: number;
  revenueGrowthVsYesterday: number | null;
  pendingOrders: number;
  overduePendingOrders: number;
  completedOrders: number;
  shippingOrders: number;
  cancelledOrders: number;
  cancelRate: number;
  outOfStockVariants: number;
  lowStockVariants: number;

  executiveSummary: string[];
  topProducts: ReportTopProductRowDto[];
  urgentStockItems: ReportStockRowDto[];
  slowMovingItems: ReportStockRowDto[];
  insights: ReportInsightDto[];
  trend7Days: ReportDayPointDto[];
  paymentChannels: ReportShareItemDto[];
  sizes: ReportShareItemDto[];
  colors: ReportShareItemDto[];
  aiContext: string;
}
```

#### 3.6.4. 7 Bộ DTO cho MCP Server (đối chiếu 1:1 `mcp-server/index.js`)
```ts
// 1. GET /api/v1/mcp/low-stock
interface McpLowStockItemDto {
  variantId: number; productId: number; productName: string; categoryName: string;
  size: string; color: string; sku: string | null; stockQuantity: number;
  price: number; salePrice: number | null;
}
interface McpLowStockResponse { count: number; threshold: number; message: string; data: McpLowStockItemDto[]; }

// 2. GET /api/v1/mcp/revenue-summary
interface McpStatusBreakdownDto { status: string; orderCount: number; totalValue: number; }
interface McpRevenueSummaryResponse {
  periodDays: number;
  completedRevenue: number;
  completedRevenueFormatted: string;
  completedOrders: number;
  averageOrderValueFormatted: string;
  statusBreakdown: McpStatusBreakdownDto[];
}

// 3. POST /api/v1/mcp/coupons
interface McpCreateCouponRequest {
  code: string;         // ^[A-Z0-9_-]{3,20}$
  name: string;         // 3..150
  discountType: 'PERCENT' | 'FIXED_AMOUNT';
  discountValue: number;// PERCENT: 1..50; FIXED_AMOUNT: 1..2000000
  maxDiscount?: number;
  minOrderValue?: number; // mặc định 0
  quantity?: number;      // 1..10000, mặc định 100
  durationDays?: number;  // 1..365, mặc định 30
}
interface McpCreateCouponResponse {
  success: boolean;
  message: string;
  coupon: {
    id: number; code: string; name: string; discountType: string;
    discountValueFormatted: string; maxDiscountFormatted: string;
    minOrderValueFormatted: string; quantity: number; durationDays: number; status: 'ACTIVE';
  };
}

// 4 & 5. GET /api/v1/mcp/products/search & /latest
interface McpProductRowDto {
  id: number; name: string; categoryName: string; price: number; salePrice: number | null;
  priceFormatted: string; salePriceFormatted: string | null;
  gender: string; status: string; createdAt: string;
  totalStockQuantity: number; variantCount: number;
}
interface McpProductsResponse { keyword: string; filterStatus: string; count: number; products: McpProductRowDto[]; }
interface McpLatestProductsResponse { filterDays: number | 'all_time'; filterStatus: string; count: number; latestProducts: McpProductRowDto[]; }

// 6. GET /api/v1/mcp/recent-sales (KHÔNG trả riêng shippingFee)
interface McpRecentSaleItemDto {
  orderCode: string; customerName: string; recipientName: string;
  orderStatus: string; orderStatusText: string;
  paymentMethod: string; paymentMethodText: string;
  paymentStatus: string; paymentStatusText: string;
  createdAt: string; productName: string; size: string; color: string;
  quantity: number; unitPrice: number; unitPriceFormatted: string;
  subtotal: number; subtotalFormatted: string;
  orderSubtotal: number; orderSubtotalFormatted: string;
  discountAmount: number; discountAmountFormatted: string;
  orderTotalAmount: number; orderTotalAmountFormatted: string;
}
interface McpTopSellingProductDto {
  productName: string; size: string; color: string;
  totalQuantitySold: number; totalRevenue: number; totalRevenueFormatted: string;
}
interface McpRecentSalesResponse {
  periodDays: number; filterStatus: string; recentSalesCount: number;
  recentSales: McpRecentSaleItemDto[];
  topSellingProducts: McpTopSellingProductDto[];
}

// 7. GET /api/v1/mcp/stock-history
interface McpStockHistoryRowDto {
  id: number; receiptCode: string | null; type: string; typeText: string;
  quantityChange: number; stockAfter: number; supplier: string | null;
  importPrice: number | null; importPriceFormatted: string | null;
  reason: string | null; createdAt: string;
  productName: string; size: string; color: string; sku: string | null;
  performedByName: string | null; performedByEmail: string | null; performedByRole: string | null;
  orderCode: string | null;
}
interface McpStockHistoryResponse {
  periodDays: number; filterType: string; keyword: string; count: number;
  stockHistory: McpStockHistoryRowDto[];
}
```

---

## 4. Luồng nghiệp vụ quan trọng

### 4.1. Đăng ký OTP & Quên mật khẩu OTP
- **Đăng ký:** `POST /auth/register/send-otp` validate đầy đủ (`@gmail.com`, SĐT VN, mật khẩu 6–50 không khoảng trắng, không trùng email đã xác thực / SĐT user khác) → lưu tạm `PendingRegistration` (hạn **5 phút**, chưa ghi DB) → gửi OTP 6 số (qua n8n webhook `REGISTER_OTP`, lỗi thì fallback SMTP). Khi `verify-otp` hợp lệ (hoặc khớp mã demo `111111` kể cả đã hết hạn): tạo `Account(CUSTOMER, ACTIVE, emailVerified=true)` + `UserProfile`, xóa pending (chặn tạo trùng nếu gọi verify 2 lần).
- **Quên mật khẩu:** `POST /auth/forgot-password/send-otp` nhận email (mọi domain) hoặc SĐT → lưu OTP + hạn 5 phút vào `account.verification_code/expiry` → gửi webhook `RESET_PASSWORD_OTP` / SMTP. `verify-otp` kiểm tra mã (chưa xóa). `reset` kiểm tra lại mã (chấp nhận `111111`), bắt buộc mật khẩu mới **≥ 8 ký tự**, lưu hash BCrypt mới và xóa `verification_code/expiry`.

### 4.2. Đặt hàng từ giỏ vs Mua ngay, Áp Coupon & Phí giao hàng
- **Hai đường mua:**
  - *Từ giỏ:* đọc toàn bộ `cart_item` của hồ sơ, từ chối nếu giỏ rỗng; đặt xong thì xóa giỏ.
  - *Mua ngay:* truyền `buyNowVariantId` + `buyNowQuantity` (`>= 1`), **không** xóa giỏ hiện có sau khi tạo đơn.
- **Tái kiểm tra phía server & Giao dịch nguyên tử:** Đọc lại SKU (`ACTIVE`, `stockQuantity >= qty`), giá hiệu lực (`salePrice` nếu `0 < salePrice < price`, ngược lại `price`), trừ tồn bằng optimistic lock (`version`), ghi `StockHistory(SALE, -qty)`, tăng `coupon.usedCount`, lưu `Order` + `OrderItem` trong **1 transaction**. Nếu bất kỳ dòng nào hết hàng/xung đột → rollback toàn bộ (trả `409`).
- **Quy tắc Coupon:**
  - `minOrderValue` so với **tạm tính toàn đơn (`subtotal`)**.
  - Nếu có `applicableCategoryId`, chỉ tính giảm trên `eligibleSubtotal` (tổng các dòng thuộc danh mục đó).
  - `PERCENT`: `round(eligibleSubtotal * discountValue / 100, 0, HALF_UP)`, áp trần `maxDiscount`, không vượt `eligibleSubtotal`.
  - `FIXED_AMOUNT`: `min(discountValue, eligibleSubtotal)`.
  - `FREESHIP`: nếu `discountValue <= 0` giảm toàn bộ `shippingFee`, ngược lại `min(discountValue, shippingFee)`.
  - `perUserLimit` (mặc định `1`): đếm đơn dùng mã đó có `status != CANCELLED`.
  - `NEW_CUSTOMER`: từ chối nếu tổng đơn của hồ sơ `> 0` (**đếm cả đơn đã hủy** theo đúng Java gốc). `VIP`: lưu/hiển thị ở Admin, không chặn ở checkout (khớp Java gốc).
- **Hành vi phí giao hàng (Giữ nguyên 2 luồng gốc):**
  - Luồng web Checkout (`GET /checkout/preview`, `POST /checkout/apply-coupon`, `POST /orders` theo `CheckoutController`): dùng phí cố định **`30.000đ`**, tổng `max(0, subtotal - discountAmount + shippingFee)`.
  - Hàm `OrderService.calculateShippingFee` (nếu có luồng nội bộ/test riêng gọi trực tiếp): miễn phí giao từ **`1.000.000đ`**, dưới mức đó `30.000đ`.

### 4.3. Thanh toán (COD, VietQR, Ví điện tử mô phỏng 10 phút)
- **COD:** Đơn khởi tạo `PENDING` + `UNPAID`. Nhân viên bấm thu tiền (`mark-cod-paid`) → `PAID` + `paidAt` (không tự đổi `OrderStatus`). Khi đơn sang `COMPLETED`, nếu đang `UNPAID` tự đánh dấu `PAID`.
- **BANK_TRANSFER (VietQR):** Sinh URL `https://img.vietqr.io/image/{bankId}-{bankAccount}-compact2.png?amount={totalAmount}&addInfo={memo}&accountName={holder}`. Nhân viên xác nhận (`mark-bank-paid`) → `PAID` + `paidAt`, nếu đang `PENDING` tự chuyển `CONFIRMED`.
- **E_WALLET (Mô phỏng):** Khởi tạo `PENDING` + `UNPAID` (đã trừ tồn & ghi `SALE`), hạn **10 phút** từ `createdAt`.
  - Mở `GET /checkout/payment/{orderId}` khi hết hạn (`remainingSeconds <= 0`): tự động gọi nhánh thất bại (`FAILED` + hủy đơn + hoàn kho/coupon).
  - `POST .../success`: `PAID` + `paidAt`, `PENDING → CONFIRMED`, gửi webhook n8n.
  - `POST .../fail`: `FAILED`, nếu đang `PENDING` thì hủy đơn + hoàn kho + hoàn lượt coupon.

### 4.4. Chuyển trạng thái đơn & Hủy đơn hoàn kho
- **Chuyển trạng thái tuyến tính (Admin/Staff):** `PENDING → CONFIRMED → SHIPPING → COMPLETED` (từng bước một; không nhảy cóc, không quay lui, `COMPLETED` & `CANCELLED` là trạng thái kết thúc; gửi lại cùng trạng thái là idempotent).
- **Hủy đơn:**
  - *Khách hàng:* chỉ được hủy khi `status == PENDING`.
  - *Admin/Staff:* được hủy khi `status` là `PENDING` hoặc `CONFIRMED`.
  - *Tác vụ hoàn trả nguyên tử (1 lần duy nhất):* đặt `CANCELLED` + `cancelledAt` + `cancelReason`, cộng lại tồn cho từng SKU và ghi `StockHistory(CANCELLED_ORDER, +qty, performedBy = null)`, giảm `coupon.usedCount` đi 1 (nếu `> 0`), đổi `E_WALLET` chưa thanh toán sang `FAILED`.

### 4.5. Quản trị Sản phẩm, Ma trận Biến thể & Kho hàng
- **Danh mục:** Ẩn danh mục (`HIDDEN`) → cascade toàn bộ sản phẩm con sang `INACTIVE` + xóa vector danh mục. Hiện lại (`VISIBLE`) → reindex vector, **không** tự bật lại sản phẩm con. Không bật được sản phẩm thuộc danh mục `HIDDEN`.
- **Ma trận biến thể:** Mỗi cặp `SIZE___COLOR` sinh 1 SKU `PRD-{productId:05d}-{seq:03d}`. Khi sửa sản phẩm: cặp cũ giữ nguyên `id/sku/stockQuantity` (bỏ chọn → `INACTIVE`, chọn lại → `ACTIVE`); cặp mới sinh tiếp `maxSeq + 1` với tồn `0`.
- **Nhập kho (`IMPORT`):** Sinh mã `PN-yyyyMMdd-000N`, cộng tồn, ghi `StockHistory(IMPORT, +qty)` trong 1 transaction.
- **Kiểm kê (`ADJUSTMENT`):** Sinh mã `PKK-yyyyMMdd-000N`, cấm trùng SKU trong phiếu, đặt `stockQuantity = actualStock`, ghi `StockHistory(ADJUSTMENT, diff = actual - system)`.

### 4.6. Tìm kiếm 3 tầng (pgvector), Chatbot Streaming & Báo cáo/n8n/MCP
- **Tìm kiếm 3 tầng (`GET /products/search`):** (1) Khớp tên trực tiếp → (2) Khớp chuỗi bỏ dấu tiếng Việt trên `name + categoryName` → (3) Nếu tầng 1+2 rỗng và `q.length >= 2`, tìm vector `pgvector` (embedding `bge-m3` 1024 chiều, cosine distance, tối đa 3 kết quả; dịch vụ lọc `<= 0.6`, controller lọc `<= 1.0`). Tắt Ollama vẫn tìm được tầng 1+2.
- **Chatbot (`POST /chatbot/stream`):**
  - **Giao thức streaming BE ↔ FE:** BE trả `200 OK` với header `Content-Type: text/plain; charset=utf-8`, `Cache-Control: no-cache`, flush từng chunk UTF-8 (KHÔNG bọc `event:/data:` của SSE). Phía **Angular FE bắt buộc đọc từng đoạn bằng `fetch('/api/v1/chatbot/stream', { method: 'POST', ... })` kết hợp `response.body.getReader()` + `new TextDecoder('utf-8')` với `{ stream: true }`** (và `AbortController` để dừng khi đóng khung chat), cập nhật signal/UI ngay khi nhận từng chunk — **không** dùng `HttpClient.post(..., { responseType: 'text' })` mặc định vì sẽ đợi xong toàn bộ request mới hiển thị.
  - **Tư vấn size:** Bảng tư vấn size Nam (`S:<57kg/<165cm`, `M:57–65/165–171`, `L:66–74/172–177`, `XL:75–83/178–183`, `XXL:>=84/>=184`) và Nữ/Mặc định (`S:<46/<156`, `M:46–53/156–163`, `L:54–61/164–169`, `XL:62–70/170–175`, `XXL:>=71/>=176`). Khi đủ số đo: lấy cỡ lớn hơn giữa chiều cao & cân nặng; thích rộng (`RELAXED`) +1 bậc; thích ôm (`SLIM`) lấy cỡ nhỏ hơn.
- **Tập trạng thái doanh thu (Giữ nguyên 4 định nghĩa khác nhau theo từng phân hệ gốc):**
  1. **Dashboard (tháng/năm/tuần/top 5) & Statistics:** `COMPLETED`, `DELIVERED`, `SHIPPING`, `PROCESSING`, `CONFIRMED` *(bỏ `PENDING`, `CANCELLED`)*.
  2. **Dashboard Intraday (`todayTotalRevenue`, `hourlyRevenues`):** `status != CANCELLED` *(có gồm `PENDING`)*.
  3. **Daily Report (`/api/v1/reports/daily-sales`, PDF):** `PENDING`, `CONFIRMED`, `SHIPPING`, `COMPLETED` *(có gồm `PENDING`)*.
  4. **MCP (`get_revenue_summary`):** chỉ `COMPLETED`.
- **Webhook n8n outbound (giữ nguyên các điểm gọi gốc):** Gửi `POST` bất đồng bộ khi đặt đơn mới (`ORDER_CREATED`), ví thanh toán thành công, Admin đổi trạng thái/xác nhận chuyển khoản/COD (`ORDER_STATUS_UPDATED`), và gửi đồng bộ cho OTP trước khi fallback SMTP. *(Các nút quick-confirm/quick-cancel ở Dashboard và khách tự hủy đơn ở Java gốc không gọi webhook).*

---

## 5. Bảng truy vết (Java gốc → API mới → DTO → Quyền)

| Nhóm | Nguồn Java (Controller & URL) | API mới (`/api/v1/...`) | Request / Response DTO | Quyền |
|---|---|---|---|---|
| Health | `AuthController` (DB check) | `GET /health` | — / `HealthResponse` | Public |
| Auth | `SecurityConfig` `POST /login` | `POST /auth/login` | `LoginRequest` / `LoginResponse` (+ `Set-Cookie`) | Public |
| Auth | *(Mới cho JWT)* | `POST /auth/token/refresh` | Cookie `fs_refresh_token` / `RefreshTokenResponse` | Cookie + CSRF |
| Auth | `AuthController` `GET /logout` | `POST /auth/token/logout` | Cookie `fs_refresh_token` / `MessageResponse` | Cookie + CSRF |
| Auth | `GlobalModelAttributes`, `Cart/WishlistAdvice` | `GET /auth/me` | — / `CurrentUserResponse` | Public |
| Auth | `AuthController` `POST /register/send-otp` | `POST /auth/register/send-otp` | `RegisterSendOtpRequest` / `RegisterSendOtpResponse` | Public |
| Auth | `AuthController` `POST /register/verify-otp` | `POST /auth/register/verify-otp` | `VerifyOtpRequest` / `VerifyOtpResponse` | Public |
| Auth | `AuthController` `POST /register/resend-otp` | `POST /auth/register/resend-otp` | `ResendOtpRequest` / `MessageResponse` | Public |
| Auth | `AuthController` `POST /forgot-password/send-otp` | `POST /auth/forgot-password/send-otp` | `ForgotPasswordSendOtpRequest` / `ForgotPasswordSendOtpResponse` | Public |
| Auth | `AuthController` `POST /forgot-password/verify-otp` | `POST /auth/forgot-password/verify-otp` | `VerifyOtpRequest` / `MessageResponse` | Public |
| Auth | `AuthController` `POST /forgot-password/resend-otp` | `POST /auth/forgot-password/resend-otp` | `ResendOtpRequest` / `MessageResponse` | Public |
| Auth | `AuthController` `POST /forgot-password/reset-password` | `POST /auth/forgot-password/reset` | `ResetPasswordRequest` / `MessageResponse` | Public |
| Account | `AccountController` `GET /account`, `POST /update-profile` | `GET/PUT /account/profile` | `UpdateCustomerProfileRequest` / `AccountProfileResponse` | Authenticated |
| Account | `AccountController` `POST /account/change-password` | `PUT /account/password` | `ChangePasswordRequest` / `MessageResponse` | Authenticated |
| Address | `AccountController` `/account/address/*` | `GET/POST/PUT/PATCH/DELETE /account/addresses*` | `Create/UpdateAddressRequest` / `ShippingAddressDto` | Authenticated |
| Admin Acc | `AdminAccountController` `/admin/account*` | `GET /admin/account`, `PUT .../profile`, `PUT .../password` | `UpdateAdminProfileRequest`, `ChangePasswordRequest` / `AdminProfileResponse` | STAFF+ |
| Storefront | `UserController` `GET /` | `GET /products/latest` | Query / `PagedResponse<ProductCardDto>` | Public |
| Storefront | `ShopController` `GET /shop`, `GET /shop/{id}` | `GET /products`, `GET /products/{id}`, `GET /categories` | Query / `PagedResponse<ProductCardDto>`, `ProductDetailResponse` | Public |
| Storefront | `SaleController` `GET /sale` | `GET /sale` | Query / `SalePageResponse` | Public |
| Search | `ProductSearchController` `GET /api/products/search` | `GET /products/search` | `q`, `limit` / `List<ProductSearchSuggestionDto>` | Public |
| Wishlist | `WishlistController` `/wishlist*` | `GET/POST/DELETE /wishlist*` | Path `productId` / `WishlistResponse`, `WishlistToggleResponse` | Authenticated |
| Cart | `CartController` `/cart*` | `GET/POST/PUT/DELETE /cart*` | `AddToCartRequest`, `UpdateCartItemRequest` / `CartResponse` | Authenticated |
| Checkout | `CheckoutController` `GET/POST /checkout`, `/payment/{id}*` | `GET /checkout/preview`, `POST /checkout/apply-coupon`, `POST /orders`, `/checkout/payment/{id}*` | `PlaceOrderRequest` / `CheckoutPreviewResponse`, `PlaceOrderResponse`, `WalletPaymentSessionResponse` | Authenticated |
| Orders | `OrderController` `/orders*` | `GET /orders`, `GET /orders/{id}`, `POST /orders/{id}/cancel` | `CancelOrderRequest` / `CustomerOrdersResponse`, `OrderDetailResponse` | Authenticated |
| Admin Cat | `AdminCategoryController` `/admin/categories*` | `GET/POST/PUT/PATCH/DELETE /admin/categories*` | `CategoryUpsertRequest` / `AdminCategoriesResponse`, `AdminCategoryDto` | STAFF+ |
| Admin Prod | `AdminProductController` `/admin/products*` | `GET/POST/PUT/PATCH/DELETE /admin/products*` | `Create/UpdateProductRequest` / `AdminProductsResponse`, `AdminProductMutationResponse` | STAFF+ |
| Inventory | `AdminInventoryController` `/admin/inventory*` | `GET /admin/inventory`, `POST .../import`, `POST .../audit`, `GET .../history*` | `ImportStockRequest`, `AuditStockRequest` / `AdminInventoryResponse`, `StockHistoryItemDto` | STAFF+ |
| Admin Ord | `AdminOrderController` `/admin/orders*` | `GET /admin/orders*`, `PATCH .../status`, `POST .../mark-bank-paid`, `POST .../mark-cod-paid` | `UpdateOrderStatusRequest` / `AdminOrdersResponse`, `AdminOrderDetailResponse` | STAFF+ |
| Coupons | `AdminCouponController` `/admin/coupons*` | `GET/POST/PUT/PATCH/DELETE /admin/coupons*`, `GET .../export` | `Create/UpdateCouponRequest` / `AdminCouponsResponse`, `.xlsx` | STAFF+ |
| Users | `AdminUserController` `/admin/users*`, `/admin/accounts*` | `GET/POST/PATCH/DELETE /admin/users*` | `CreateAdminUserRequest`, `UpdateUserRoleRequest` / `AdminUsersResponse` | **ADMIN** |
| Settings | `AdminSettingsController` `GET /admin/settings` | `GET /admin/settings` | — / `AdminSettingsResponse` | STAFF+ |
| Dashboard | `AdminController` `/admin/dashboard*` | `GET /admin/dashboard`, `PUT .../target`, `POST .../quick-*` | `UpdateDashboardTargetRequest` / `AdminDashboardDto` | STAFF+ |
| Statistics | `AdminStatisticsController` `/admin/statistics*` | `GET /admin/statistics`, `GET /admin/statistics/export` | `startDate`, `endDate` / `AdminStatisticsDto`, `.xlsx` | STAFF+ |
| Vector | `ProductSearchController` `GET /admin/embeddings/rebuild` | `POST /admin/embeddings/rebuild` | `force` / `EmbeddingRebuildResponse` | STAFF+ |
| Reports | `ReportApiController` `/api/reports/*` | `GET /reports/daily-sales`, `GET/POST /reports/daily-pdf`, `POST /reports/ai-analysis` | `DailyPdfRequest` / `DailySalesReportResponse`, `.pdf`, `DailyAiAnalysisResponse` | Service / STAFF+ |
| Chatbot | `ChatbotController` `/api/chatbot/*` | `POST /chatbot/stream`, `GET /chatbot/products/{id}` | `ChatbotStreamRequest` / `text/plain` stream, `ChatbotProductSummaryDto` | Public |
| MCP | `mcp-server/index.js` (7 tools SQL trực tiếp) | `GET/POST /mcp/*` (7 endpoints) | Query / `McpCreateCouponRequest` / `Mcp*Response` | Service (API Key) |

---

## 6. Kết quả xác minh từ mã nguồn & Lưu ý chuyển đổi

1. **Trạng thái legacy `PROCESSING` / `DELIVERED` trong bảng `orders` (Đã xác minh):** Đã quét toàn bộ file `database/*.sql` của repo Java gốc — có **0 dòng** mang giá trị `PROCESSING` hoặc `DELIVERED`. Hai chuỗi này trong `AdminDashboardService`, `AdminStatisticsRepository`, `OrderController` chỉ là phòng vệ legacy. BE giữ enum `OrderStatus` đúng 5 giá trị (`PENDING`, `CONFIRMED`, `SHIPPING`, `COMPLETED`, `CANCELLED`) và giữ nguyên điều kiện lọc tương đương trong query để khớp 100% logic gốc.
2. **Dòng `diff == 0` khi kiểm kê kho (Đã xác minh bằng unit test):** `InventoryServiceAuditTest.java` (dòng 107, 115, 129–132) kiểm chứng trực tiếp rằng `auditStockReceipt` **vẫn lưu bản ghi `StockHistory(ADJUSTMENT, quantityChange = 0)`** cho dòng không lệch (với cùng `auditCode`), nhưng **không cộng** dòng đó vào `changedItemCount`. BE triển khai đúng hành vi test này.
3. **Trạng thái `emailVerified` khi đăng nhập (Đã xác minh):** `SecurityConfig.customAuthenticationProvider` gốc chỉ kiểm tra `passwordEncoder.matches` (`401 password`) và `status != BANNED` (`403 locked`), **không** chặn `emailVerified == false`. Để giữ đúng hành vi gốc khi chuyển đổi, `POST /api/v1/auth/login` giữ nguyên hành vi không chặn `emailVerified == false` (tài khoản tạo mới qua đăng ký OTP luôn có `emailVerified = true`; tài khoản do Admin tạo có thể tùy chọn `emailVerified`).
4. **Cấu hình `X-Api-Key` cho n8n và MCP:** Không lưu key thật trong hợp đồng hay Git. BE đọc key từ biến môi trường / User Secrets (`API_KEYS__N8N_REPORTS`, `API_KEYS__MCP_READ`, `API_KEYS__MCP_COUPON_WRITE`). Khi cập nhật workflow `n8n-workflows/fashionshop-daily-report-pro.json` sang `http://127.0.0.1:5000/api/v1/reports/...`, gắn header `X-Api-Key` lấy từ n8n Credentials/Env (chỉ lưu placeholder trong file JSON mẫu).
5. **Thư mục `FashionShopNet/`:** Repo Java nguồn `HEAD 4ac03b7` (`fashion-ecommerce-springboot`) không chứa thư mục `FashionShopNet/`; toàn bộ hợp đồng này được đối chiếu 100% trực tiếp từ mã nguồn Java, SQL dumps, unit tests, `mcp-server/index.js`, `n8n-workflows/` và `postman/`.
6. **Cấu hình VietQR ngân hàng (`shop.bank.*`) & Secret dịch vụ ngoài:** Không trả bất kỳ secret nào (DB, SMTP, Gemini, Cloudinary, JWT signing key) qua API; chỉ thông tin công khai `shop.bank.*` (ngân hàng, số tài khoản, chủ tài khoản, nội dung chuyển khoản) được trả trong `CheckoutPreviewResponse` / `OrderDetailResponse` để dựng mã VietQR.
