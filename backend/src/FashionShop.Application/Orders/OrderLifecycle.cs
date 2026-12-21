using FashionShop.Domain;

namespace FashionShop.Application;

// Orchestrates the order rules. The caller owns the transaction and SaveChanges.
public sealed class OrderLifecycle(IOrderLifecycleStore store)
{
    public void Stock(ProductVariant v, int delta, long orderId, long? actor = null)
    {
        var remaining = (long)v.StockQuantity + delta;
        if (remaining is < 0 or > int.MaxValue)
            throw new Fault(409, "Tồn kho không hợp lệ. Vui lòng kiểm tra lại số lượng.");
        v.StockQuantity = (int)remaining;
        v.Version++;
        store.AddHistory(new() { VariantId = v.Id, QuantityChange = delta, StockAfter = v.StockQuantity, OrderId = orderId, Type = delta < 0 ? "SALE" : "CANCELLED_ORDER", CreatedAt = DateTime.UtcNow, PerformedById = actor });
    }

    public void Cancel(Orders o, string? reason, long? actor)
    {
        if (o.Status is not ("PENDING" or "CONFIRMED")) throw new Fault(400, "Không thể hủy đơn");
        o.CancelReason = reason;
        o.CancelledAt = DateTime.UtcNow;
        o.Status = "CANCELLED";
        if (o.PaymentMethod == "E_WALLET" && o.PaymentStatus == "UNPAID")
            o.PaymentStatus = "FAILED";
        foreach (var i in store.Items(o.Id))
            Stock(store.Variant(i.VariantId) ?? throw new Fault(404, "Không tìm thấy biến thể"), i.Quantity, o.Id, actor);
        if (o.CouponId is long id && store.Coupon(id)is { UsedCount: > 0 } c)
            c.UsedCount--;
    }

}
