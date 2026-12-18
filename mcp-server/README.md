# Tích hợp FashionShop với MCP và n8n

## MCP qua stdio

1. Dùng Node.js 22 trở lên. Chạy `npm ci` và `npm test` trong thư mục `mcp-server`. Bài kiểm tra dùng API mô phỏng, không tạo voucher thật.
2. Sao chép `.env.example` thành `.env`. Giữ dấu / cuối URL API. Dùng HTTPS khi truy cập máy khác.
3. Đặt hai khóa riêng theo bảng dưới, khởi động lại API rồi cấu hình ứng dụng MCP chạy `node` với đối số là đường dẫn tuyệt đối tới `index.js`.

| Biến môi trường của API | Biến trong .env của MCP | Quyền |
|---|---|---|
| `API_KEYS__MCP_READ` | `MCP_READ` | Đọc dữ liệu qua sáu công cụ |
| `API_KEYS__MCP_COUPON_WRITE` | `MCP_COUPON_WRITE` | Tạo voucher. Bỏ trống nếu chỉ đọc |

## Báo cáo n8n

1. Đặt khóa riêng `API_KEYS__N8N_REPORTS` cho API. Muốn phân tích bằng Gemini, đặt thêm `Gemini__Key` ở backend.
2. Nhập `n8n-workflows/fashionshop-daily-report-pro.json` vào n8n. Gắn cùng một credential Header Auth có tên header `X-Api-Key` và giá trị là khóa báo cáo vào cả ba nút HTTP. Khi dùng Docker, thay địa chỉ loopback bằng địa chỉ API mà container truy cập được.
3. Chọn SMTP và thay cả hai địa chỉ email mẫu. Kiểm tra tệp PDF trước khi bật lịch 22 giờ theo giờ Việt Nam. Workflow mặc định tắt.
4. Đặt `N8n__OtpWebhook` cho OTP và `N8n__OrderWebhook` cho thông báo đơn. `N8n__Webhook` chỉ dùng dự phòng cho đơn hàng khi chưa đặt `N8n__OrderWebhook`. Hai webhook cần workflow riêng với báo cáo. Chỉ trỏ đến máy chủ tin cậy vì nội dung có thông tin người nhận. Không lưu khóa vào Git.

## Chỉ mục tìm kiếm

Chạy Ollama với mô hình `bge-m3`. Khi thiết lập lần đầu, gọi `POST /api/v1/admin/embeddings/rebuild` với Bearer token của Admin hoặc Staff. Sau đó API cập nhật nền khi sản phẩm hoặc danh mục thay đổi. Hàng đợi nằm trong bộ nhớ. Nếu API dừng giữa chừng hoặc Ollama mất kết nối, gọi lại API đồng bộ.
