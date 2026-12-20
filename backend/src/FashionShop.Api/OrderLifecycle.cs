// Dùng cùng quy tắc hoàn kho và thông báo cho API và tác vụ hết hạn ví.
public sealed class OrderLifecycle(Shop db, IConfiguration config, IHttpClientFactory clients, ILogger<OrderLifecycle> log)
{
    public static readonly TimeSpan WalletLifetime = TimeSpan.FromMinutes(10);
    public static bool WaitingForWallet(Orders o) => o.PaymentMethod == "E_WALLET" && o.PaymentStatus != "PAID";

    public void Stock(ProductVariant v, int delta, long orderId, long? actor = null)
    {
        var remaining = (long)v.StockQuantity + delta;
        if (remaining is < 0 or > int.MaxValue)
            throw new Fault(409, "Tồn kho không hợp lệ. Vui lòng kiểm tra lại số lượng.");
        v.StockQuantity = (int)remaining;
        v.Version++;
        db.History.Add(new() { VariantId = v.Id, QuantityChange = delta, StockAfter = v.StockQuantity, OrderId = orderId, Type = delta < 0 ? "SALE" : "CANCELLED_ORDER", CreatedAt = DateTime.UtcNow, PerformedById = actor });
    }

    public void Cancel(Orders o, string? reason, long? actor)
    {
        if (o.Status is not ("PENDING" or "CONFIRMED")) throw new Fault(400, "Không thể hủy đơn");
        o.CancelReason = reason;
        o.CancelledAt = DateTime.UtcNow;
        o.Status = "CANCELLED";
        if (o.PaymentMethod == "E_WALLET" && o.PaymentStatus == "UNPAID")
            o.PaymentStatus = "FAILED";
        foreach (var i in db.OrderItems.Where(i => i.OrderId == o.Id).ToList())
            Stock(db.ProductVariants.Find(i.VariantId) ?? throw new Fault(404, "Không tìm thấy biến thể"), i.Quantity, o.Id, actor);
        if (o.CouponId is long id && db.Coupons.Find(id)is { UsedCount: > 0 } c)
            c.UsedCount--;
    }

    public async Task Notify(Orders o, string type = "ORDER_STATUS_UPDATED")
    {
        if ((config["N8n:OrderWebhook"] ?? config["N8n:Webhook"]) is not { Length: > 0 } url)
            return;
        using var client = clients.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(4);
        try
        {
            var customerEmail = await (from u in db.UserProfiles
                join a in db.Accounts on u.AccountId equals a.Id
                where u.Id == o.UserProfileId select a.Email).FirstOrDefaultAsync();
            var rows = await (from i in db.OrderItems
                join v in db.ProductVariants on i.VariantId equals v.Id
                where i.OrderId == o.Id
                select new { i.ProductName, i.Size, i.Color, i.Quantity, i.UnitPrice, v.StockQuantity }).ToListAsync();
            var low = rows.Where(x => x.StockQuantity <= 5).ToList();
            var state = o.Status switch
            {
                "PENDING" => "Chờ xác nhận", "CONFIRMED" => "Đã xác nhận", "SHIPPING" => "Đang giao",
                "COMPLETED" => "Hoàn thành", "CANCELLED" => "Đã hủy", _ => o.Status
            };
            var created = type == "ORDER_CREATED";
            var payload = new
            {
                eventType = type, orderId = o.Id, o.OrderCode, o.Status, o.CancelReason, o.ShippingFee, o.Subtotal, o.DiscountAmount, o.PaymentMethod, o.PaymentStatus,
                orderStatus = o.Status, orderStatusText = state, notifyAdmin = created, totalAmountRaw = o.TotalAmount,
                totalAmount = o.TotalAmount.ToString("N0", System.Globalization.CultureInfo.GetCultureInfo("vi-VN")),
                actionMessage = created ? "Đơn hàng đã được tạo" : $"Cập nhật đơn hàng • {state}",
                customerEmail, o.RecipientName, o.RecipientPhone, o.ShippingAddress, createdAt = o.CreatedAt.Local(),
                paymentMethodText = o.PaymentMethod switch { "COD" => "Thanh toán khi nhận hàng", "BANK_TRANSFER" => "Chuyển khoản", _ => "Ví điện tử" },
                paymentStatusText = o.PaymentStatus switch { "PAID" => "Đã thanh toán", "FAILED" => "Thất bại", _ => "Chưa thanh toán" },
                isPaid = o.PaymentStatus == "PAID",
                items = rows.Select(x => new { x.ProductName, x.Size, x.Color, x.Quantity, x.UnitPrice }),
                hasLowStock = low.Count > 0,
                lowStockItems = low.Select(x => new { x.ProductName, x.Size, x.Color, remainingStock = x.StockQuantity }),
                lowStockHtml = string.Concat(low.Select(x => "<p>" + System.Net.WebUtility.HtmlEncode(
                    $"{x.ProductName} ({x.Size} / {x.Color}) còn {x.StockQuantity}") + "</p>"))
            };
            if (config["N8n:WebhookKey"] is { Length: > 0 } key)
                client.DefaultRequestHeaders.Add("X-Api-Key", key);
            using var response = await client.PostAsJsonAsync(url, payload);
            response.EnsureSuccessStatusCode();
        }
        catch (Exception)
        {
            log.LogWarning("Webhook failed for order {Id}", o.Id);
        }
    }
}
