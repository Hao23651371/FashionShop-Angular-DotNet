# FashionShop · Angular và .NET

Đồ án cửa hàng thời trang chuyển từ Java sang Angular 21 SSR và ASP.NET Core Web API .NET 10. Backend chia thành các lớp API, Application, Domain và Infrastructure, dùng PostgreSQL 17 và pgvector. Giao diện khách hàng và quản trị dùng chung API dưới `/api/v1`.

## Chức năng và quyền truy cập

| Vai trò | Chức năng |
|---|---|
| Khách chưa đăng nhập | Xem danh mục, tìm kiếm, lọc sản phẩm và khuyến mãi, hỏi chatbot, đăng ký và khôi phục mật khẩu qua OTP |
| CUSTOMER | Quản lý hồ sơ, địa chỉ, yêu thích và giỏ hàng. Mua ngay hoặc đặt từ giỏ, áp mã giảm giá, xem đơn của mình, hủy khi đang chờ xác nhận |
| STAFF | Vào khu quản trị, xem dashboard và thống kê, cập nhật mục tiêu, quản lý danh mục, sản phẩm, kho, đơn hàng, voucher, xem cài đặt, xuất báo cáo và xây lại chỉ mục vector |
| ADMIN | Có các quyền của STAFF và quản lý tài khoản, đổi vai trò, khóa, mở khóa, đặt lại mật khẩu và xóa tài khoản theo điều kiện của API |

STAFF hiện có cả quyền xóa sản phẩm, danh mục và voucher theo điều kiện nghiệp vụ. Trang `/admin/users` và API `/api/v1/admin/users` dành riêng cho ADMIN. Quản lý hồ sơ cá nhân tại `/admin/account` là chức năng riêng. Access token dùng Bearer, refresh token lưu trong cookie HttpOnly. Xem [cấu hình backend](backend/README.md) và [hợp đồng API](docs/api-contract.md).

Đơn đi từ PENDING → CONFIRMED → SHIPPING → COMPLETED. Khách chỉ hủy đơn PENDING của mình. Nhân viên có thể hủy khi PENDING hoặc CONFIRMED. Hủy đơn hoàn lại tồn kho và lượt dùng voucher nếu có. COD thu khi nhận hàng, chuyển khoản dùng VietQR và xác nhận thủ công. Ví điện tử là mô phỏng thành công, thất bại hoặc hết hạn sau 10 phút.

## Chạy trên Windows

1. Cài .NET 10 SDK, Node.js 24 với npm, PostgreSQL 17 có extension vector. Tạo database trống `fashionshop`. Chọn **một** tệp SQL trong `backend/database`. Dùng `FashionShopDB_PostgreSQL.sql` để lấy dữ liệu mẫu hoặc `FashionShopDB_Schema.sql` nếu chỉ cần cấu trúc. Không nhập lại trên database đang dùng.
2. Đặt `ConnectionStrings:Shop` bằng User Secrets của FashionShop.Api hoặc cấu hình `backend/.local/pgpass.conf` theo README backend. Với database trống chưa có tài khoản, xem hướng dẫn Bootstrap. Giữ mật khẩu, khóa API và credential n8n ngoài Git.
3. Từ thư mục gốc, mở hai terminal và chạy lần lượt mỗi khối dưới đây. Có thể dùng Visual Studio mở `backend/FashionShop.slnx` và chạy profile http thay cho terminal đầu.

```powershell
dotnet restore backend/FashionShop.slnx
dotnet run --project backend/src/FashionShop.Api --launch-profile http
```

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd start
```

Mở [cửa hàng](http://localhost:4200), [quản trị](http://localhost:4200/admin) và [kiểm tra API](http://localhost:5000/api/v1/health). Angular dev server chuyển tiếp `/api/**` đến cổng 5000.

## Tích hợp

- **Chatbot** dùng Ollama bge-m3 tạo vector 1.024 chiều trong `public.product_embedding`, tìm sản phẩm kết hợp điều kiện giá, màu, cỡ và tồn kho. Chạy `ollama pull bge-m3` và `ollama pull qwen2.5:3b`. Cấu hình Gemini hoặc mô hình cục bộ theo [hướng dẫn chatbot](docs/chatbot.md). Bản SQL mẫu cần tạo vector sau khi nhập. Worker bổ sung sản phẩm còn thiếu khi API khởi động. Có thể gọi `POST /api/v1/admin/embeddings/rebuild` bằng tài khoản STAFF hoặc ADMIN.
- **Claude Desktop và MCP** dùng Node.js qua stdio. Sáu công cụ đọc dữ liệu và một công cụ tạo voucher dùng hai khóa riêng. Cài phụ thuộc, đặt khóa và cấu hình đường dẫn theo [hướng dẫn MCP](mcp-server/README.md). Claude cần backend và PostgreSQL hoạt động để lấy dữ liệu.
- **OTP và đơn hàng** dùng hai webhook POST riêng của n8n trên cổng 5678. Đặt `N8n__OtpWebhook` cho `/webhook/send-otp`, `N8n__OrderWebhook` cho `/webhook/new-order`. Tắt DemoOtp khi thử gửi thật. Cần publish workflow tương ứng, cấu hình email và kết nối Google Sheets nếu dùng đồng bộ đơn. Hai webhook này chưa có bản xuất trong thư mục workflow.
- **Báo cáo 22h** dùng [workflow mẫu](n8n-workflows/fashionshop-daily-report-pro.json). Cấu hình múi giờ Asia/Ho_Chi_Minh, thay email mẫu, gắn SMTP và Header Auth X-Api-Key khớp `API_KEYS__N8N_REPORTS` cho ba nút HTTP trước khi publish. API tổng hợp KPI, biểu đồ 7 ngày, sản phẩm, thanh toán, tồn kho theo biến thể, đề xuất và phụ lục đơn trong PDF. Cần giữ n8n, backend và PostgreSQL hoạt động khi đến giờ chạy. Tồn kho là số tại lúc xuất, doanh thu tính trên đơn không hủy, có thể gồm đơn chưa thanh toán.

## Kiểm thử và phạm vi đã rà soát ngày 18/12/2026

Chạy từ thư mục gốc sau khi cài phụ thuộc. Bài thử chatbot cần API đang chạy và danh mục mẫu. Kiểm thử MCP dùng API mô phỏng.

```powershell
dotnet build backend/FashionShop.slnx --no-restore
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend test -- --watch=false
npm.cmd --prefix mcp-server test
pwsh -File backend/tests/chatbot-smoke.ps1
```

- Đã nhập thử SQL đầy đủ vào database tạm, có 69 tài khoản, 30 sản phẩm, 290 biến thể và 156 đơn. Đây là bản mẫu tại thời điểm xuất. Dữ liệu trên máy có thể thay đổi sau đó.
- Đã thử API với ADMIN, STAFF và CUSTOMER trên database tạm. STAFF bị từ chối quản lý người dùng, CUSTOMER bị từ chối các trang quản trị đã kiểm tra. Đã thử COD đến hoàn tất, hủy, sai thứ tự trạng thái, vượt tồn, mã giảm giá không tồn tại, gửi lặp cùng khóa, ví mô phỏng thành công và thất bại. Các ca này được chạy riêng, chưa có đủ mã kiểm thử hồi quy trong repo.
- Cả 5 tình huống chatbot đều đạt. Đã kiểm tra hợp đồng 7 công cụ MCP bằng API mô phỏng và gọi thành công 6 công cụ đọc qua stdio với API .NET và PostgreSQL trên máy. Chưa tạo voucher thật qua Claude.
- Backend build thành công, không có cảnh báo. Kiểm tra kiểu TypeScript và template Angular đạt. Máy kiểm thử bị từ chối quyền đọc thư mục cha khi esbuild đóng gói và chạy ng test, nên chưa xác nhận bản build production và SSR.
- Nhóm đã thử giao diện điện thoại, Postman Collection, kịch bản demo, báo cáo đồ án, sơ đồ kiến trúc, ERD, Use Case và Sequence. Luồng mua đến giao hàng mới thử một phần. Các tài liệu này do nhóm theo dõi riêng, chưa kiểm định lại trong đợt rà soát này.

### Đợt 1 · Giao hàng, ví và thông báo đơn

- Giỏ hàng và checkout dùng giá bán sau sale, trước voucher. Từ 1.000.000 ₫ giao miễn phí, thấp hơn thu 30.000 ₫. Khi phí bằng 0, không áp dụng hoặc trừ lượt mã FREESHIP. Đơn cũ giữ nguyên giá đã lưu.
- Dashboard và chi tiết đơn chặn duyệt đơn ví chưa thanh toán. Duyệt hàng loạt bỏ qua các đơn đó. Khách vẫn thanh toán được trong 10 phút.
- WalletExpiryWorker chạy khi API khởi động và mỗi 30 giây, quét tối đa 100 đơn mỗi lượt. Ví PENDING và UNPAID quá hạn chuyển sang CANCELLED và FAILED, hoàn tồn và trả lượt voucher. Nếu API tắt, đợt quét tiếp theo xử lý khi mở lại.
- OrderLifecycle gửi ORDER_STATUS_UPDATED sau khi lưu thay đổi, gồm duyệt nhanh, duyệt hàng loạt, hủy nhanh, khách tự hủy và hết hạn ví. Khi gửi webhook lỗi, API ghi cảnh báo và giữ kết quả đã lưu. Chưa có hàng đợi gửi lại.
- Đã thử trên PostgreSQL tạm với webhook mô phỏng ở 999.999 ₫, 1.000.000 ₫ và 1.000.001 ₫. Đã kiểm tra duyệt đơn, bỏ qua ví chờ trả tiền, hủy tự động, hoàn kho và lượt mã. Cần thử lại email và Sheets qua n8n thật.

### Các điểm cần xử lý hoặc kiểm thử tiếp

1. Kiểm tra giỏ có biến thể bị ẩn, vượt tồn, hai người mua món cuối cùng, voucher hết lượt, chuyển khoản chờ đối soát và hoàn tiền đơn đã thanh toán bị hủy.
2. Development cho phép đọc báo cáo nếu chưa đặt khóa. Đặt khóa trước khi chia sẻ môi trường. Thử lại OTP, email PDF, đồng bộ đơn, Claude Desktop và luồng trình duyệt trên môi trường chạy đủ dịch vụ.
