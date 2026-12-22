using FashionShop.Domain;
using FashionShop.Application;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using System.Net.Http.Json;

namespace FashionShop.Infrastructure;

public sealed class N8nOrderNotifier(Shop db, IConfiguration config, IHttpClientFactory clients, ILogger<N8nOrderNotifier> log) : IOrderNotifier // Class dùng để gửi thông báo về trạng thái đơn hàng đến webhook của N8n
{
    public async Task Notify(Orders o, string type = "ORDER_STATUS_UPDATED") // Gửi thông báo về trạng thái đơn hàng đến webhook của N8n
    {
        if ((config["N8n:OrderWebhook"] ?? config["N8n:Webhook"]) is not { Length: > 0 } url) // Nếu không có cấu hình webhook thì không gửi thông báo
            return;
        using var client = clients.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(4);
        try
        {
            var customerEmail = await (from u in db.UserProfiles // Lấy email của khách hàng từ bảng UserProfiles và Accounts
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
