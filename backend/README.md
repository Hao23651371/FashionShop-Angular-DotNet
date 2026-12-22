# FashionShop API

## Phân tầng Backend

- **FashionShop.Api**: HTTP routing, Controller, xác thực/phân quyền, middleware, cấu hình và đăng ký Dependency Injection trong `Program.cs`.
- **FashionShop.Application**: các Service trong `Services/` xử lý nghiệp vụ sản phẩm, giỏ hàng, đơn hàng, voucher, tài khoản, kho, thống kê, báo cáo và MCP; `OrderLifecycle` xử lý hủy đơn, hoàn tồn kho và lượt dùng voucher; `ChatbotService` điều phối tư vấn sản phẩm. Các interface trong `Persistence/` và `Services/IShopIntegrations.cs` định nghĩa cách truy cập dữ liệu và tích hợp mà không phụ thuộc trực tiếp vào EF Core hay ASP.NET Core.
- **FashionShop.Domain**: entity và quy tắc nghiệp vụ độc lập với hạ tầng, ví dụ `OrderRules` (thời hạn ví, kiểm tra chờ thanh toán).
- **FashionShop.Infrastructure**: `Shop` (EF Core), `Persistence/ShopRepository.*.cs` chứa các truy vấn LINQ to Entities, thao tác ghi, SQL và giao dịch database; triển khai các interface, pgvector, Ollama/BGE-M3, Gemini, n8n, SMTP, Cloudinary, tạo PDF/Excel, khởi tạo database và các Worker chạy nền.

Quan hệ tham chiếu: Application → Domain; Infrastructure → Application/Domain; API → Application/Infrastructure (đăng ký DI). Controller không trực tiếp dùng `Shop`, `DbContext` hoặc truy vấn database. Application làm việc qua interface repository; chỉ Infrastructure thực thi truy vấn. LINQ trên List đã tải về vẫn được sử dụng trong Application để tính phí, lọc theo quy tắc tiếng Việt, tính thống kê và tạo dữ liệu phản hồi.

Ví dụ luồng xem danh sách sản phẩm:

```text
Angular → GET /api/v1/products
→ Api/Controllers/Catalog.cs: Products()
→ Application/Services/Catalog/CatalogService.cs: Products(), Filter()
→ Application/Persistence/IShopRepository.Catalog.cs: VisibleProducts()
→ Infrastructure/Persistence/ShopRepository.Catalog.cs: VisibleProducts()
→ EF Core (Shop.cs) → PostgreSQL
```

`CatalogService` và `CheckoutService`, cũng như `IShopRepository` và `ShopRepository`, dùng partial class/interface để chia mã theo chức năng nhưng vẫn chia sẻ cùng một đối tượng trong request. `Program.cs` đăng ký implementation của interface bằng Dependency Injection; repository và nghiệp vụ dùng cùng một DbContext scoped để giữ các giao dịch, khóa đồng thời và cập nhật tồn kho.

Luồng hủy đơn: Controller → `OrderLifecycle` → `IOrderLifecycleStore` → `OrderLifecycleStore` → EF Core/PostgreSQL. Thông báo n8n được gửi qua `IOrderNotifier` sau khi lưu thành công. Luồng chatbot: Controller → `ChatbotService` → `IChatCatalog`/`IChatAdvice` → các dịch vụ Infrastructure.

### Chatbot (RAG + tư vấn theo quy tắc)

- Application/Chat: `ChatbotContextAnalyzer` phân tích số đo, lịch sử hội thoại, form và hoàn cảnh; `ChatIntentParser` nhận diện giá, voucher, sale, kích cỡ, màu, tồn kho; `ChatbotService` điều phối, xếp hạng, đối chiếu dữ liệu thật và dựng prompt.
- Infrastructure/AI: `ChatCatalog` truy vấn PostgreSQL/pgvector, `OllamaEmbeddingClient` gọi BGE-M3 (1024 chiều), `AiGenerationClient` nhận SSE từ Gemini hoặc NDJSON từ Ollama, chuyển các câu tư vấn về Application. Backend tự dựng giá, tồn kho và ID sản phẩm, không phụ thuộc vào link do LLM tạo.
- Infrastructure/Workers: `ChatbotWarmupWorker` làm nóng model trong nền; có thể tắt qua `Chatbot__Warmup=false`. Mặc định ưu tiên Gemini, fallback Ollama nếu cấu hình model; có thể chọn `Chatbot__Provider=ollama` hoặc tắt fallback bằng `Chatbot__FallbackToOllama=false`.
- API/Controllers/Assistant.cs giữ nguyên route chatbot và trả text/plain từng đoạn với header X-Product-Ids. Angular nhận ID thật và tải thẻ. Tư vấn thông thường tối đa 5 mẫu; lọc giá hiển thị tối đa 7, ghi rõ mẫu xấp xỉ nếu phải bổ sung. Sale theo danh mục có thể hiển thị toàn bộ mẫu đúng danh mục.
- Dữ liệu voucher luôn lấy từ database; không tự tạo mã khi không còn voucher. Phí giao hàng giữ theo nghiệp vụ checkout hiện tại (30.000 ₫, miễn phí từ 1.000.000 ₫).

Kiểm tra ranh giới phân tầng, 106 action API, nghiệp vụ giỏ hàng/voucher/idempotency/token, chatbot và tích hợp bằng dữ liệu giả (không truy cập database và không gọi dịch vụ thật):

```powershell
dotnet run --project backend/tests/ArchitectureSmoke/ArchitectureSmoke.csproj
```

## Import thông báo n8n

1. Import `n8n-workflows/fashionshop-send-otp.json` và `n8n-workflows/fashionshop-new-order.json`. Nếu đã có workflow đang dùng cùng đường dẫn, chỉ bật một bản cho mỗi đường dẫn.
2. Ở cả hai nút Nhận sự kiện, chọn Header Auth với tên `X-Api-Key`. Đặt biến môi trường `N8n__WebhookKey` của API cùng giá trị rồi khởi động lại API. Dùng khóa riêng cho webhook. Các webhook cũ vẫn hoạt động khi để trống biến này nếu không yêu cầu xác thực.
3. Chọn SMTP cho mỗi nút Gửi email và thay `shop@example.invalid` bằng địa chỉ đã xác minh. Trong nút Soạn thư của đơn hàng, thay `admin@example.invalid` bằng email quản trị.
4. Publish rồi cấu hình `N8n__OtpWebhook` và `N8n__OrderWebhook` theo URL production của hai nút. Dùng HTTPS nếu gọi ra ngoài máy. OTP đợi kết quả gửi để API có thể dùng SMTP dự phòng. Đơn hàng trả lời ngay khi nhận sự kiện, nên cần kiểm tra việc nhận thư riêng. Chỉ quản trị viên nhận cảnh báo tồn thấp khi tạo đơn.

## Chạy API

Chạy bằng .NET 10 và PostgreSQL 17 có pgvector. Với database mới, có thể chạy `backend/database/FashionShopDB_Schema.sql` một lần trên database trống để tạo 16 bảng. Tệp này không chứa dữ liệu người dùng hoặc sản phẩm. Bỏ qua bước này nếu đã nhập dữ liệu FashionShop.

Khi chạy FashionShop.Api trong Visual Studio ở môi trường Development, đặt `ConnectionStrings:Shop` trong Manage User Secrets hoặc tạo tệp cục bộ `backend/.local/pgpass.conf` với một dòng `localhost:5432:fashionshop:postgres:<mật khẩu>` (thay toàn bộ phần trong dấu ngoặc nhọn). Git bỏ qua thư mục này và bản xuất dữ liệu gốc. Chạy từ thư mục dự án API để đường dẫn tương đối tới tệp mật khẩu hoạt động.

## Khởi tạo trên Windows

Mở PowerShell tại thư mục gốc. Các lệnh sau chỉ đặt cấu hình cho cửa sổ PowerShell hiện tại. Thay tên đăng nhập PostgreSQL và email quản trị khi cần. Nhập mật khẩu khi được hỏi.

```powershell
dotnet restore backend/FashionShop.slnx
dotnet build backend/FashionShop.slnx --no-restore
$pgPassword = Read-Host "PostgreSQL password" -MaskInput
$env:ConnectionStrings__Shop = 'Host=localhost;Port=5432;Database=fashionshop;Username=postgres;Password="' + $pgPassword.Replace('"','""') + '";Timeout=2'
$env:InitializeDatabase = "true"
$env:Bootstrap__Email = Read-Host "Email admin"
$env:Bootstrap__Password = Read-Host "Mật khẩu admin (ít nhất 12 ký tự)" -MaskInput
$env:DemoOtp = "true"
dotnet run --project backend/src/FashionShop.Api --launch-profile http
```

Read-Host -MaskInput cần PowerShell 7.1 trở lên. Với Visual Studio, mở backend/FashionShop.slnx, chọn FashionShop.Api làm Startup Project, dùng Manage User Secrets để đặt các khóa tương ứng (thay dấu __ bằng dấu :). Chọn profile http.

- API chạy ở http://localhost:5000/api/v1/health. Angular chạy ở http://localhost:4200 và proxy /api sang cổng 5000.
- InitializeDatabase dùng EnsureCreated cho database trống. Đây không phải cơ chế cập nhật schema. Bootstrap chỉ tạo admin khi bảng account trống. Sau lần đầu tắt InitializeDatabase và gỡ hai biến Bootstrap.
- DemoOtp chỉ áp dụng Development, bỏ gửi thư và chấp nhận 111111. Hãy tắt khi dùng dữ liệu thật. Reset bởi admin dùng mật khẩu demo trong Development, môi trường khác tạo mật khẩu ngẫu nhiên.
- Jwt__Key cần ít nhất 32 byte ngẫu nhiên. Development tự sinh khóa tạm khi chưa cấu hình. Ngoài Development phải đặt khóa, FrontendOrigin và dùng HTTPS. Access token 30 phút, cookie refresh tối đa 7 ngày từ lúc đăng nhập.
- Trong Development, n8n dùng hai webhook POST đã Publish. N8n__OtpWebhook trỏ đến http://127.0.0.1:5678/webhook/send-otp cho đăng ký, quên mật khẩu và gửi lại mã. N8n__OrderWebhook trỏ đến http://127.0.0.1:5678/webhook/new-order cho đơn hàng. N8n__Webhook cũ chỉ dự phòng cho đơn hàng. Khi triển khai, đặt riêng hai biến theo địa chỉ thực tế. Cấu hình SMTP dự phòng qua Smtp__Host, Smtp__Port, Smtp__From, Smtp__User, Smtp__Password (STARTTLS). Không lưu khóa trong Git.
- API_KEYS__N8N_REPORTS, API_KEYS__MCP_READ, API_KEYS__MCP_COUPON_WRITE là ba khóa độc lập. Báo cáo cho phép bỏ khóa trong Development nếu chưa đặt khóa.
- VietQR dùng Bank__Id, Bank__Name, Bank__Account và Bank__Holder. Upload dùng Cloudinary__Cloud, Cloudinary__Key, Cloudinary__Secret.
- Gemini__Key và Gemini__Model dùng cho phân tích báo cáo và tư vấn. Ollama__Url mặc định http://localhost:11434, Ollama__ChatModel tùy chọn. Tìm kiếm vector cần pgvector, quyền tạo extension và Ollama bge-m3. Gọi POST /api/v1/admin/embeddings/rebuild với JWT nhân viên sau khi thay đổi danh mục sản phẩm. PDF dùng font Arial trên Windows.
- Hợp đồng chung ở docs/api-contract.md. Đối chiếu các tích hợp trên môi trường phát triển trước khi sử dụng với dữ liệu thật.
