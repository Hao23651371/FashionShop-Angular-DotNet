# Chatbot FashionShop

## Cách chạy

Khởi động PostgreSQL, Ollama và API. Dùng môi trường Development nếu chạy với cấu hình riêng của máy. Cần mô hình bge-m3 cho vector và qwen2.5:3b nếu muốn chạy tư vấn dự phòng. Cài bằng `ollama pull bge-m3` và `ollama pull qwen2.5:3b` nếu chưa có.

Tệp riêng `backend/.local/chat.local.json` đã được Git bỏ qua. Ví dụ cho máy mới, thay khóa rỗng bằng khóa riêng nếu sử dụng Gemini.

```json
{
  "Chatbot": { "GeminiKey": "", "GeminiModel": "gemini-3.1-flash-lite" },
  "Ollama": { "ChatModel": "qwen2.5:3b" }
}
```

Có thể dùng biến môi trường Chatbot__GeminiKey, Chatbot__GeminiModel và Ollama__ChatModel. Gemini__Key và Gemini__Model là cấu hình dùng chung có ưu tiên cao hơn. Khởi động lại API sau khi thay đổi. Khi bật Gemini, câu hỏi tư vấn, tối đa sáu lượt hội thoại và tên, giá sản phẩm gợi ý được gửi tới Google. Không nhập mật khẩu hoặc thông tin riêng tư vào chat.

## Các điểm xử lý chính

| Tệp và dòng tham khảo | Vai trò |
|---|---|
| backend/src/FashionShop.Api/Program.cs 16–22 | Đọc cấu hình phát triển |
| backend/src/FashionShop.Api/ProductIndexWorker.cs 16, 30–47 | Chờ tải mô hình, tìm sản phẩm còn thiếu vector khi khởi động |
| backend/src/FashionShop.Api/Controllers/Assistant.cs 55–70, 166–171 | Chọn khóa Gemini, trả lời chính sách và chuyển cho Recommend |
| backend/src/FashionShop.Api/Controllers/ChatRecommendations.cs 7–22 | CatalogController.Kind, Budget nhận diện loại sản phẩm và ngân sách tối đa |
| ChatRecommendations.cs 23–108 | Recommend đọc ngữ cảnh, tìm kiếm kết hợp từ khóa, quy tắc và vector, lọc biến thể, tạo danh sách thẻ |
| ChatRecommendations.cs 109 trở đi | ChatAdvice thử Gemini rồi Ollama. Nếu cả hai lỗi vẫn trả tên và giá từ database |
| frontend/src/app/features/chatbot/chatbot-widget.component.ts 562–584, 695–765 | Hiển thị tồn kho, xử lý hủy, nạp thẻ theo thứ tự |
| backend/tests/chatbot-smoke.ps1 | Kiểm tra năm tình huống với dữ liệu mẫu |

## Kiểm tra

Chạy `./backend/tests/chatbot-smoke.ps1` từ thư mục gốc với API ở cổng 5000. Trong trình duyệt mở Network, xem phản hồi POST /api/v1/chatbot/stream. X-Chat-Provider cho biết Gemini hoặc Ollama khi có lời tư vấn từ mô hình. Các câu trả lời trực tiếp và dự phòng không có header này. X-Product-Ids chứa tối đa bốn ID để FE lấy thẻ qua GET /api/v1/chatbot/products/{id}.

Kiểm tra vector bằng `SELECT count(*), min(vector_dims(embedding)) FROM product_embedding;`. Chỉ lập chỉ mục sản phẩm ACTIVE thuộc danh mục VISIBLE. Khi cần làm mới vector cũ, gọi POST /api/v1/admin/embeddings/rebuild với tài khoản quản trị có quyền.
