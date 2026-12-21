using FashionShop.Domain;
using FashionShop.Application;

namespace FashionShop.Infrastructure;

// Uses the same scoped Shop instance as the API/worker, preserving transactions.
public sealed class OrderLifecycleStore(Shop db) : IOrderLifecycleStore
{
    public IReadOnlyList<OrderItem> Items(long orderId) => db.OrderItems.Where(i => i.OrderId == orderId).ToList();
    public ProductVariant? Variant(long id) => db.ProductVariants.Find(id);
    public Coupon? Coupon(long id) => db.Coupons.Find(id);
    public void AddHistory(StockHistory history) => db.History.Add(history);
}
