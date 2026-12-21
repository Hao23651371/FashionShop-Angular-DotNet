using FashionShop.Domain;

namespace FashionShop.Application;

public interface IOrderLifecycleStore //interface truy xuất dữ liệu đơn hàng
{
    IReadOnlyList<OrderItem> Items(long orderId);
    ProductVariant? Variant(long id);
    Coupon? Coupon(long id);
    void AddHistory(StockHistory history);
}
