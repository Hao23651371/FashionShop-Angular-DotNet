using FashionShop.Domain;
using static FashionShop.Application.Formatting;
using System.Text.RegularExpressions;

namespace FashionShop.Application;

public sealed partial class CatalogService
{
    public object LowStock(int threshold = 5)
    {
        Check(threshold is >= 0 and <= 1000);
        var data = Data.LowStock(threshold);
        return new
        {
            count = data.Count,
            threshold,
            message = "Tồn kho thấp",
            data
        };
    }

    public object RevenueSummary(int days = 7)
    {
        Check(days is >= 1 and <= 365);
        var since = Now.AddDays(-days);
        var rows = Data.OrdersSince(since);
        var done = rows.Where(o => o.Status == "COMPLETED").ToList();
        var completedRevenue = done.Sum(o => o.TotalAmount);
        return new
        {
            periodDays = days,
            completedRevenue,
            completedRevenueFormatted = Money(completedRevenue),
            completedOrders = done.Count,
            averageOrderValueFormatted = Money(completedRevenue / Math.Max(1, done.Count)),
            statusBreakdown = rows.GroupBy(o => o.Status).Select(g => new { status = g.Key, orderCount = g.Count(), totalValue = g.Sum(o => o.TotalAmount) })
        };
    }

    public record Promo(string Code, string Name, string DiscountType, decimal DiscountValue, decimal? MaxDiscount, decimal MinOrderValue = 0, int Quantity = 100, int DurationDays = 30);
    public object PromoCode(Promo r)
    {
        Check(Regex.IsMatch(r.Code, "^[A-Z0-9_-]{3,20}$") && r.Name.Trim().Length is >= 3 and <= 150 && r.Quantity is >= 1 and <= 10000 && r.DurationDays is >= 1 and <= 365);
        Check(r.DiscountType is "PERCENT" or "FIXED_AMOUNT" && r.DiscountValue >= 1 && r.DiscountValue <= (r.DiscountType == "PERCENT" ? 50 : 2000000));
        var c = WriteCoupon(new(), new(r.Code, r.Name, null, r.DiscountType, r.DiscountValue, r.MaxDiscount, r.MinOrderValue, r.Quantity, null, Now, Now.AddDays(r.DurationDays)));
        return new { success = true, message = "Đã tạo mã", coupon = new { c.Id, c.Code, c.Name, c.DiscountType, discountValueFormatted = c.DiscountType == "PERCENT" ? c.DiscountValue + "%" : Money(c.DiscountValue), maxDiscountFormatted = c.MaxDiscount.HasValue ? Money(c.MaxDiscount.Value) : "Không giới hạn", minOrderValueFormatted = Money(r.MinOrderValue), c.Quantity, r.DurationDays, c.Status } };
    }

    object[] McpRows(string keyword, string status, int limit, int? days)
    {
        Check(limit is >= 1 and <= 50 && days is null or >= 1 and <= 365);
        var since = Now.AddDays(-(days ?? 1));
        return Data.McpProducts(status, days, since).Where(p => Fold(p.Name + " " + Names[p.CategoryId]).Contains(Fold(keyword))).Take(limit).Select(p =>
        {
            var variants = Data.AllProductVariants(p.Id);
            return new
            {
                p.Id,
                p.Name,
                categoryName = Names[p.CategoryId],
                p.Price,
                p.SalePrice,
                priceFormatted = Money(p.Price),
                salePriceFormatted = p.SalePrice.HasValue ? Money(p.SalePrice.Value) : null,
                p.Gender,
                p.Status,
                createdAt = p.CreatedAt.Local(),
                totalStockQuantity = variants.Sum(v => v.StockQuantity),
                variantCount = variants.Count
            };
        }).ToArray();
    }

    public object McpSearch(string keyword = "", string status = "ALL", int limit = 10)
    {
        var products = McpRows(keyword, status, limit, null);
        return new
        {
            keyword,
            filterStatus = status,
            count = products.Length,
            products
        };
    }

    public object McpLatest(int? days, string status = "ALL", int limit = 10)
    {
        var latestProducts = McpRows("", status, limit, days);
        return new
        {
            filterDays = (object? )days ?? "all_time",
            filterStatus = status,
            count = latestProducts.Length,
            latestProducts
        };
    }

    public object McpHistory(int days = 30, string type = "IMPORT_AND_AUDIT", string keyword = "", int limit = 20)
    {
        Check(days is >= 1 and <= 365 && limit is >= 1 and <= 100);
        var stockHistory = HistoryRows(keyword, DateOnly.FromDateTime(Now.Local()).AddDays(1 - days), null, type, "ALL").Take(limit).ToList();
        return new
        {
            periodDays = days,
            filterType = type,
            keyword,
            count = stockHistory.Count,
            stockHistory
        };
    }

    public object Sales(int days = 30, int limit = 20, string status = "EXCLUDE_CANCELLED")
    {
        Check(days is >= 1 and <= 365 && limit is >= 1 and <= 100);
        var since = Now.AddDays(-days);
        var rows = Data.RecentSales(since, status);
        var recentSales = rows.Take(limit).Select(x =>
        {
            var o = x.Order;
            var i = x.Item;
            return new
            {
                o.OrderCode,
                customerName = x.FullName,
                o.RecipientName,
                orderStatus = o.Status,
                orderStatusText = o.Status,
                o.PaymentMethod,
                paymentMethodText = o.PaymentMethod,
                o.PaymentStatus,
                paymentStatusText = o.PaymentStatus,
                createdAt = o.CreatedAt.Local(),
                i.ProductName,
                i.Size,
                i.Color,
                i.Quantity,
                i.UnitPrice,
                unitPriceFormatted = Money(i.UnitPrice),
                subtotal = i.UnitPrice * i.Quantity,
                subtotalFormatted = Money(i.UnitPrice * i.Quantity),
                orderSubtotal = o.Subtotal,
                orderSubtotalFormatted = Money(o.Subtotal),
                o.DiscountAmount,
                discountAmountFormatted = Money(o.DiscountAmount),
                orderTotalAmount = o.TotalAmount,
                orderTotalAmountFormatted = Money(o.TotalAmount)
            };
        }).ToList();
        var topSellingProducts = rows.GroupBy(x => new { x.Item.ProductName, x.Item.Color, x.Item.Size }).Select(g => new { g.Key.ProductName, g.Key.Color, g.Key.Size, totalQuantitySold = g.Sum(x => x.Item.Quantity), totalRevenue = g.Sum(x => x.Item.Quantity * x.Item.UnitPrice), totalRevenueFormatted = Money(g.Sum(x => x.Item.Quantity * x.Item.UnitPrice)) }).OrderByDescending(x => x.totalQuantitySold).Take(10);
        return new
        {
            periodDays = days,
            filterStatus = status,
            recentSalesCount = recentSales.Count,
            recentSales,
            topSellingProducts
        };
    }
}
