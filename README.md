# FashionShop

FashionShop là đồ án website bán quần áo, gồm **cửa hàng cho khách mua sắm** và **trang quản trị cho nhân viên**. Khách có thể chọn màu, kích cỡ, áp mã giảm giá và theo dõi đơn hàng. Nhân viên xử lý đơn và quản lý tồn kho theo từng biến thể sản phẩm (SKU).

Dự án được chuyển từ Java sang Angular 21 SSR và ASP.NET Core Web API (.NET 10). Dữ liệu được lưu trong PostgreSQL 17. Phần tìm kiếm sản phẩm bằng AI sử dụng pgvector.

[Chạy trên máy cá nhân](#cai-dat) · [Thử mua hàng](#dung-thu) · [Tích hợp tùy chọn](#tich-hop) · [Xử lý lỗi](#xu-ly-loi)

## Người dùng có thể làm gì?

| Vai trò | Chức năng |
| --- | --- |
| Khách truy cập | Xem sản phẩm và khuyến mãi, tìm kiếm, lọc, hỏi chatbot, đăng ký và khôi phục mật khẩu qua OTP |
| Khách hàng (`CUSTOMER`) | Quản lý hồ sơ, địa chỉ, danh sách yêu thích và giỏ hàng. Mua ngay, dùng voucher, theo dõi và hủy đơn đang chờ xác nhận |
| Nhân viên (`STAFF`) | Quản lý danh mục, sản phẩm, nhập kho, kiểm kê, xử lý đơn và voucher. Xem doanh thu, đặt mục tiêu và xuất báo cáo |
| Quản trị viên (`ADMIN`) | Có các quyền của nhân viên và quyền quản lý tài khoản, phân vai trò, khóa hoặc mở khóa tài khoản |

**Thanh toán** hỗ trợ COD, chuyển khoản qua VietQR với xác nhận thủ công và ví điện tử mô phỏng. Đơn ví chưa trả tiền sẽ tự hủy sau 10 phút. Khi hủy đơn, hệ thống hoàn tồn kho và trả lượt voucher đã dùng.

**Phí giao hàng** là 30.000 ₫ cho đơn dưới 1.000.000 ₫. Từ 1.000.000 ₫ được miễn phí. Ngưỡng này tính theo giá bán sau giảm giá sản phẩm, trước khi trừ voucher.

<a id="cai-dat"></a>
## Chạy trên máy cá nhân

Hướng dẫn dành cho Windows với PowerShell 7.1 trở lên. Để thử mua hàng bằng COD, bạn có thể bỏ qua phần cấu hình AI, email, n8n và MCP.

### 1. Chuẩn bị

| Công cụ | Mục đích |
| --- | --- |
| Git | Tải mã nguồn |
| .NET 10 SDK | Biên dịch và chạy API |
| Node.js 24 và npm | Cài thư viện và chạy Angular |
| PostgreSQL 17, psql và pgvector | Lưu dữ liệu. Cả hai tệp SQL đều tạo extension `vector`, kể cả khi chưa bật chatbot |

Cài pgvector cho đúng phiên bản PostgreSQL đang chạy. Nếu dùng lệnh bên dưới, hãy thêm thư mục `bin` của PostgreSQL vào PATH hoặc dùng pgAdmin ở bước 2. Angular CLI được cài cùng các thư viện của frontend.

```powershell
git clone https://github.com/Hao23651371/FashionShop-Angular-DotNet.git
Set-Location FashionShop-Angular-DotNet
```

Nếu GitHub yêu cầu đăng nhập, dùng tài khoản có quyền truy cập kho mã nguồn.

### 2. Tạo cơ sở dữ liệu

Đảm bảo dịch vụ PostgreSQL đang chạy. Các lệnh sau dùng tài khoản PostgreSQL `postgres`, cổng mặc định `5432` và một database **mới** tên `fashionshop`. Nhập mật khẩu PostgreSQL khi được hỏi.

```powershell
createdb -h localhost -U postgres fashionshop
psql -h localhost -U postgres -d fashionshop -v ON_ERROR_STOP=1 -f backend/database/FashionShopDB_PostgreSQL.sql
```

Lệnh trên nạp [dữ liệu mẫu](backend/database/FashionShopDB_PostgreSQL.sql) gồm 30 sản phẩm, 290 biến thể cùng các tài khoản và đơn hàng mẫu. Nếu muốn bắt đầu với cửa hàng trống, thay tên tệp trong lệnh thứ hai bằng [FashionShopDB_Schema.sql](backend/database/FashionShopDB_Schema.sql), sau đó xem [cách tạo ADMIN đầu tiên](backend/README.md#khởi-tạo-trên-windows).

**Chỉ nhập một tệp, một lần trên database trống.** Nếu dùng pgAdmin, tạo database, mở Query Tool trên đúng database đó, mở tệp SQL đã chọn rồi bấm Execute. Nếu đã có dữ liệu cần giữ, bỏ qua bước nhập lại.

### 3. Chạy backend

Tại thư mục gốc của dự án, mở **PowerShell thứ nhất**. Thay tên tài khoản, cổng hoặc tên database nếu cấu hình của bạn khác bước 2.

```powershell
dotnet restore backend/FashionShop.slnx
$pgPassword = Read-Host "Mật khẩu PostgreSQL" -MaskInput
$env:ConnectionStrings__Shop = 'Host=localhost;Port=5432;Database=fashionshop;Username=postgres;Password="' + $pgPassword.Replace('"','""') + '"'
$env:DemoOtp = "true"
dotnet run --project backend/src/FashionShop.Api --launch-profile http
```

Giữ cửa sổ này mở. Truy cập [kiểm tra API](http://localhost:5000/api/v1/health) và tìm `"databaseConnected": true` trong kết quả. Các biến trên chỉ áp dụng trong cửa sổ hiện tại. Nếu dùng Visual Studio, xem [cấu hình User Secrets và profile http](backend/README.md).

### 4. Chạy frontend

Mở **PowerShell thứ hai** tại thư mục gốc của dự án.

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd start
```

Mở [http://localhost:4200](http://localhost:4200). Angular chuyển tiếp các yêu cầu `/api/**` tới backend trên cổng `5000`. Giữ cả hai cửa sổ mở trong lúc sử dụng. Nhấn `Ctrl+C` ở từng cửa sổ khi muốn dừng.

Lần chạy sau có thể bỏ qua bước tạo database, nhập SQL và cài thư viện nếu các phụ thuộc chưa thay đổi. Nếu mở PowerShell mới, đặt lại các biến môi trường ở bước 3.

<a id="dung-thu"></a>
## Thử mua hàng và quản lý đơn

1. Mở [Đăng ký](http://localhost:4200/register), dùng địa chỉ Gmail và số điện thoại chưa tồn tại trong dữ liệu mẫu. Khi API chạy ở Development với `DemoOtp=true`, nhập mã `111111` để xác thực. Chế độ này bỏ qua việc gửi email.
2. Đăng nhập, mở [Cửa hàng](http://localhost:4200/shop), chọn sản phẩm còn hàng, màu và kích cỡ. Thêm vào giỏ và kiểm tra số lượng trên biểu tượng giỏ hàng.
3. Mở [Giỏ hàng](http://localhost:4200/cart), nhập địa chỉ ở bước thanh toán và chọn COD. Ghi lại mã đơn để đối chiếu bên quản trị.
4. Đăng nhập bằng tài khoản nhân viên hoặc quản trị viên, mở [Trang quản trị](http://localhost:4200/admin) và tìm đơn vừa tạo. Kiểm tra các bước **Chờ xác nhận → Đã xác nhận → Đang giao → Hoàn thành**.

### Tạo tài khoản quản trị cho bản mẫu

Nếu chưa có thông tin đăng nhập quản trị, hãy đăng ký **một tài khoản thứ hai** theo bước 1 và đăng xuất. Chỉ trên database thử nghiệm của riêng bạn, mở Query Tool trong pgAdmin, thay email bên dưới bằng email vừa đăng ký rồi chạy lệnh sau.

```sql
UPDATE account
SET role = 'ADMIN'
WHERE email = 'your-demo-account@gmail.com' AND role = 'CUSTOMER'
RETURNING email, role;
```

Kiểm tra đúng một dòng trả về rồi đăng nhập lại để nhận quyền mới. Từ [Quản lý tài khoản](http://localhost:4200/admin/users), ADMIN có thể tạo tài khoản STAFF. STAFF có thể xử lý đơn hàng nhưng không được quản lý tài khoản.

<a id="tich-hop"></a>
## Tích hợp tùy chọn

| Tính năng | Cách bật |
| --- | --- |
| Chatbot tư vấn sản phẩm | Cài Ollama, tải `bge-m3` để tạo vector và cấu hình Gemini hoặc mô hình cục bộ theo [hướng dẫn chatbot](docs/chatbot.md). Vector lưu trong `product_embedding`. |
| OTP qua email và thông báo đơn | Import workflow [gửi OTP](n8n-workflows/fashionshop-send-otp.json) và [thông báo đơn hàng](n8n-workflows/fashionshop-new-order.json). Cấu hình SMTP, địa chỉ email, Header Auth và URL theo [hướng dẫn n8n](backend/README.md#import-thông-báo-n8n). Tắt `DemoOtp` khi thử gửi thật. |
| Báo cáo doanh thu lúc 22 giờ | Import [workflow báo cáo](n8n-workflows/fashionshop-daily-report-pro.json), chọn múi giờ Asia/Ho_Chi_Minh, thay email mẫu, gắn SMTP và Header Auth `X-Api-Key` khớp với `API_KEYS__N8N_REPORTS` cho các nút gọi API. Giữ các dịch vụ chạy vào giờ gửi. |
| Claude Desktop qua MCP | [Cài MCP Server](mcp-server/README.md) để dùng 6 công cụ tra cứu và 1 công cụ tạo voucher. Khóa đọc và khóa tạo voucher được cấu hình riêng. |
| VietQR và tải ảnh | Cấu hình thông tin ngân hàng và Cloudinary trong [backend](backend/README.md). |

## Tổ chức mã nguồn

| Thư mục | Nội dung |
| --- | --- |
| [frontend/src/app](frontend/src/app) | Các trang Angular, định tuyến, dịch vụ gọi API và giao diện dùng chung |
| [backend/src](backend/src) | ASP.NET Core Web API, các lớp Application, Domain và Infrastructure, truy cập dữ liệu bằng Entity Framework Core |
| [backend/database](backend/database) | SQL khởi tạo cấu trúc và dữ liệu mẫu |
| [docs](docs) | [Hợp đồng API](docs/api-contract.md), DTO, quyền truy cập và hướng dẫn chatbot |
| [mcp-server](mcp-server) và [n8n-workflows](n8n-workflows) | Công cụ MCP và workflow tự động hóa |

## Kiểm tra bản build

Chạy từ thư mục gốc sau khi cài phụ thuộc.

```powershell
dotnet build backend/FashionShop.slnx
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend test -- --watch=false
```

Để kiểm tra MCP, chạy `npm.cmd --prefix mcp-server ci` rồi `npm.cmd --prefix mcp-server test`. Để kiểm tra chatbot khi API đang chạy và đã có danh mục mẫu, chạy `pwsh -File backend/tests/chatbot-smoke.ps1`.

<a id="xu-ly-loi"></a>
## Xử lý lỗi thường gặp

| Hiện tượng | Cách kiểm tra |
| --- | --- |
| Angular báo `ECONNREFUSED 127.0.0.1:5000` | Kiểm tra [API](http://localhost:5000/api/v1/health), chạy backend với profile `http` rồi tải lại trang. |
| PostgreSQL báo `extension "vector" is not available` | Cài pgvector cho đúng bản PostgreSQL đang phục vụ database. Kiểm tra bằng `SELECT * FROM pg_available_extensions WHERE name = 'vector';` trước khi nhập SQL. |
| API không kết nối được database | Kiểm tra dịch vụ PostgreSQL, tên database, cổng và mật khẩu trong cửa sổ chạy backend. |
| Không nhận được OTP | Với bản demo, dùng mã ở bước đăng ký. Với email thật, kiểm tra webhook n8n đã publish, Header Auth và SMTP. |

## Trước khi triển khai

Hướng dẫn trên dành cho máy cá nhân. Khi triển khai, dùng cơ sở dữ liệu riêng, tắt OTP demo, bật HTTPS, đặt `Jwt__Key`, `FrontendOrigin` và khóa cho các tích hợp đang dùng. Không đưa mật khẩu, API key hoặc thông tin xác thực SMTP vào Git. Xem [cấu hình backend](backend/README.md) trước khi mở quyền truy cập từ bên ngoài.
