using FashionShop.Domain;
using FashionShop.Application;

namespace FashionShop.Infrastructure;

// Uses the same scoped Shop instance as the API/worker, preserving transactions.
//class truy xuất dữ liệu phục vụ nghiệp vụ xử lý vòng đời đơn hàng.
public sealed class OrderLifecycleStore(Shop db) : IOrderLifecycleStore
{
    public IReadOnlyList<OrderItem> Items(long orderId) => db.OrderItems.Where(i => i.OrderId == orderId).ToList(); // lấy tất cả các mục đơn hàng từ cơ sở dữ liệu có orderId bằng giá trị "orderId" được truyền vào và trả về danh sách các mục đơn hàng đó.
    public ProductVariant? Variant(long id) => db.ProductVariants.Find(id); // tìm kiếm một biến thể sản phẩm trong cơ sở dữ liệu dựa trên id của biến thể đó và trả về đối tượng ProductVariant nếu tìm thấy, hoặc null nếu không tìm thấy.
    public Coupon? Coupon(long id) => db.Coupons.Find(id);
    public void AddHistory(StockHistory history) => db.History.Add(history); // thêm một đối tượng StockHistory mới vào cơ sở dữ liệu, đại diện cho một bản ghi lịch sử tồn kho mới.
}
