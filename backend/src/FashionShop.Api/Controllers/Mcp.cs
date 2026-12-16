using System.Globalization;

public sealed partial class CatalogController
{
    IConfiguration Config => HttpContext.RequestServices.GetRequiredService<IConfiguration>();

    void Service(string key = "MCP_READ")
    {
        var expected = Config["API_KEYS:" + key];
        if (key == "N8N_REPORTS" && (User.IsInRole("ADMIN") || User.IsInRole("STAFF") || (string.IsNullOrEmpty(expected) && HttpContext.RequestServices.GetRequiredService<IWebHostEnvironment>().IsDevelopment())))
            return;
        Check(!string.IsNullOrWhiteSpace(expected) && CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(expected), Encoding.UTF8.GetBytes(Request.Headers["X-Api-Key"].ToString())), "API key không hợp lệ", 401);
    }

    static string Money(decimal n) => n.ToString("N0", CultureInfo.GetCultureInfo("vi-VN")) + " ₫";
    [HttpGet("mcp/low-stock")]
    public object LowStock(int threshold = 5)
    {
        Service();
        Check(threshold is >= 0 and <= 1000);
        var data = (
            from v in Db.ProductVariants
            join p in Db.Products on v.ProductId equals p.Id
            join c in Db.Categories on p.CategoryId equals c.Id
            where v.Status == "ACTIVE" && p.Status == "ACTIVE" && v.StockQuantity <= threshold
            orderby v.StockQuantity, v.Id
            select new
            {
                variantId = v.Id,
                v.ProductId,
                productName = p.Name,
                categoryName = c.Name,
                v.Size,
                v.Color,
                v.Sku,
                v.StockQuantity,
                p.Price,
                p.SalePrice
            }

        ).Take(100).ToList();
        return new
        {
            count = data.Count,
            threshold,
            message = "Tồn kho thấp",
            data
        };
    }

    [HttpGet("mcp/revenue-summary")]
    public object RevenueSummary(int days = 7)
    {
        Service();
        Check(days is >= 1 and <= 365);
        var since = Now.AddDays(-days);
        var rows = Db.Orders.Where(o => o.CreatedAt >= since).ToList();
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
    [HttpPost("mcp/coupons")]
    public object PromoCode(Promo r)
    {
        Service("MCP_COUPON_WRITE");
        Check(Regex.IsMatch(r.Code, "^[A-Z0-9_-]{3,20}$") && r.Name.Trim().Length is >= 3 and <= 150 && r.Quantity is >= 1 and <= 10000 && r.DurationDays is >= 1 and <= 365);
        Check(r.DiscountType is "PERCENT" or "FIXED_AMOUNT" && r.DiscountValue >= 1 && r.DiscountValue <= (r.DiscountType == "PERCENT" ? 50 : 2000000));
        var c = WriteCoupon(new(), new(r.Code, r.Name, null, r.DiscountType, r.DiscountValue, r.MaxDiscount, r.MinOrderValue, r.Quantity, null, Now, Now.AddDays(r.DurationDays)));
        return StatusCode(201, new { success = true, message = "Đã tạo mã", coupon = new { c.Id, c.Code, c.Name, c.DiscountType, discountValueFormatted = c.DiscountType == "PERCENT" ? c.DiscountValue + "%" : Money(c.DiscountValue), maxDiscountFormatted = c.MaxDiscount.HasValue ? Money(c.MaxDiscount.Value) : "Không giới hạn", minOrderValueFormatted = Money(r.MinOrderValue), c.Quantity, r.DurationDays, c.Status } });
    }

    object[] McpRows(string keyword, string status, int limit, int? days)
    {
        Service();
        Check(limit is >= 1 and <= 50 && days is null or >= 1 and <= 365);
        var since = Now.AddDays(-(days ?? 1));
        return Db.Products.Where(p => (status == "ALL" || p.Status == status) && (days == null || p.CreatedAt >= since)).OrderByDescending(p => p.CreatedAt).ThenByDescending(p => p.Id).ToList().Where(p => Fold(p.Name + " " + Names[p.CategoryId]).Contains(Fold(keyword))).Take(limit).Select(p =>
        {
            var variants = Db.ProductVariants.Where(v => v.ProductId == p.Id).ToList();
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

    [HttpGet("mcp/products/search")]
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

    [HttpGet("mcp/products/latest")]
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

    [HttpGet("mcp/stock-history")]
    public object McpHistory(int days = 30, string type = "IMPORT_AND_AUDIT", string keyword = "", int limit = 20)
    {
        Service();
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

    [HttpGet("mcp/recent-sales")]
    public object Sales(int days = 30, int limit = 20, string status = "EXCLUDE_CANCELLED")
    {
        Service();
        Check(days is >= 1 and <= 365 && limit is >= 1 and <= 100);
        var since = Now.AddDays(-days);
        var rows = (
            from o in Db.Orders
            join i in Db.OrderItems on o.Id equals i.OrderId
            join u in Db.UserProfiles on o.UserProfileId equals u.Id
            where o.CreatedAt >= since && (status == "ALL" || (status == "EXCLUDE_CANCELLED" ? o.Status != "CANCELLED" : o.Status == status))orderby o.CreatedAt descending
            select new
            {
                o,
                i,
                u.FullName
            }

        ).ToList();
        var recentSales = rows.Take(limit).Select(x =>
        {
            var o = x.o;
            var i = x.i;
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
        var topSellingProducts = rows.GroupBy(x => new { x.i.ProductName, x.i.Color, x.i.Size }).Select(g => new { g.Key.ProductName, g.Key.Color, g.Key.Size, totalQuantitySold = g.Sum(x => x.i.Quantity), totalRevenue = g.Sum(x => x.i.Quantity * x.i.UnitPrice), totalRevenueFormatted = Money(g.Sum(x => x.i.Quantity * x.i.UnitPrice)) }).OrderByDescending(x => x.totalQuantitySold).Take(10);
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
