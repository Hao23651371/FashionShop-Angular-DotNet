using Microsoft.AspNetCore.Authorization;
using ClosedXML.Excel;

public sealed partial class CatalogController
{
    (DateOnly, DateOnly) Range(DateOnly? start, DateOnly? end)
    {
        var first = Today.AddDays(1 - Today.Day);
        var a = start ?? first;
        var b = end ?? first.AddMonths(1).AddDays(-1);
        Check(a.Year >= 2 && b.Year < 9999 && b.DayNumber - a.DayNumber <= 3660);
        return (a, b < a ? a : b);
    }

    List<Orders> Period(DateOnly a, DateOnly b)
    {
        var from = Utc(a);
        var until = Utc(b.AddDays(1));
        return Db.Orders.AsNoTracking().Where(o => o.CreatedAt >= from && o.CreatedAt < until).ToList();
    }

    record StockRow(long ProductId, string ProductName, string CategoryName, int CurrentStock)
    {
        public string BadgeClass => CurrentStock == 0 ? "danger" : "warning";
        public string StatusText => CurrentStock == 0 ? "Hết hàng" : "Sắp hết";
        public string Status => StatusText;
        public string Recommendation => "Kiểm tra nhập hàng";
    }

    List<StockRow> Stocks() => (
        from p in Db.Products
        join c in Db.Categories on p.CategoryId equals c.Id
        where p.Status == "ACTIVE"
        select new StockRow(p.Id, p.Name, c.Name, Db.ProductVariants.Where(v => v.ProductId == p.Id && v.Status == "ACTIVE").Sum(v => v.StockQuantity))).ToList();
    static object Kpi(decimal value, decimal prev) => new
    {
        value,
        growthRate = Growth(value, prev)
    };
    [Authorize(Roles = Staff), HttpGet("admin/statistics")]
    public object Statistics(DateOnly? startDate, DateOnly? endDate)
    {
        var(a, b) = Range(startDate, endDate);
        var pa = a.AddMonths(-1);
        var pb = b.AddMonths(-1);
        var all = Period(a, b);
        var orders = all.Where(Counted).ToList();
        var prev = Period(pa, pb).Where(Counted).ToList();
        var sold = SoldItems(orders);
        var before = SoldItems(prev);
        decimal totalRevenue = Revenue(orders), prior = Revenue(prev);
        int qty = sold.Sum(x => x.Item.Quantity);
        var stocks = Stocks();
        var levels = stocks.ToDictionary(x => x.ProductId, x => x.CurrentStock);
        var days = b.DayNumber - a.DayNumber + 1;
        var step = days <= 10 ? 1 : 7;
        var weeklyData = Enumerable.Range(0, (days + step - 1) / step).Select(n =>
        {
            var first = a.AddDays(n * step);
            var last = first.AddDays(Math.Min(step - 1, b.DayNumber - first.DayNumber));
            var rows = orders.Where(o => Day(o) >= first && Day(o) <= last).ToList();
            return new
            {
                label = first.ToString("dd/MM") + (step == 1 ? "" : " – " + last.ToString("dd/MM")),
                revenue = Revenue(rows),
                orderCount = rows.Count,
                items = sold.Where(x => rows.Contains(x.Order)).Select(x => new { x.Order.OrderCode, x.Item.ProductName, x.Item.Color, x.Item.Size, x.Item.UnitPrice, x.Item.Quantity, totalPrice = x.Amount, soldAt = x.Order.CreatedAt.Local(), formattedSoldDate = Day(x.Order).ToString("dd/MM/yyyy") })
            };
        }).ToList();
        var best = weeklyData.MaxBy(x => x.revenue)!;
        var categoryRevenues = sold.GroupBy(x => Names[x.Product.CategoryId]).Select(g => new { name = g.Key, revenue = g.Sum(x => x.Amount), share = Ratio(g.Sum(x => x.Amount), sold.Sum(x => x.Amount)) });
        var channelRevenues = all.GroupBy(o => o.PaymentMethod).Select(g => new { channelName = g.Key, revenue = Revenue(g), share = Ratio(Revenue(g), totalRevenue), dotClass = g.Key.ToLowerInvariant(), totalOrders = g.Count(), completedOrders = g.Count(o => o.Status == "COMPLETED"), cancelledOrders = g.Count(o => o.Status == "CANCELLED"), successRate = Ratio(g.Count(o => o.Status == "COMPLETED"), g.Count()) }).ToList();
        var topProducts = sold.GroupBy(x => x.Product.Id).OrderByDescending(g => g.Sum(x => x.Item.Quantity)).Take(10).Select((g, i) =>
        {
            var currentStock = levels.GetValueOrDefault(g.Key);
            var revenue = g.Sum(x => x.Amount);
            return new
            {
                rank = i + 1,
                productId = g.Key,
                productName = g.First().Item.ProductName,
                categoryName = Names[g.First().Product.CategoryId],
                soldQuantity = g.Sum(x => x.Item.Quantity),
                revenue,
                share = Ratio(revenue, totalRevenue),
                growthRate = Growth(revenue, before.Where(x => x.Product.Id == g.Key).Sum(x => x.Amount)),
                currentStock,
                stockStatus = currentStock == 0 ? "OUT_OF_STOCK" : currentStock <= 5 ? "LOW_STOCK" : "IN_STOCK",
                stockStatusText = currentStock == 0 ? "Hết hàng" : currentStock <= 5 ? "Tồn thấp" : "Còn hàng",
                stockBadgeClass = currentStock <= 5 ? "warning" : "success",
                recommendation = currentStock <= 5 ? "Nhập thêm" : "Theo dõi"
            };
        }).ToList();
        var topProductsRevenue = topProducts.Sum(x => x.revenue);
        var grossRevenue = orders.Sum(x => x.Subtotal);
        var discountAmount = orders.Sum(x => x.DiscountAmount);
        var urgent = stocks.Where(x => x.CurrentStock <= 5).OrderBy(x => x.CurrentStock).Take(8).ToList();
        decimal pos = 0;
        var gradient = channelRevenues.Select((x, i) =>
        {
            var start = pos;
            pos += x.share;
            return FormattableString.Invariant($"hsl({i * 110} 60% 50%) {start}% {pos}%");
        }).ToArray();
        return new
        {
            startDate = a,
            endDate = b,
            dateRangeLabel = $"{a:dd/MM/yyyy} – {b:dd/MM/yyyy}",
            previousMonthLabel = $"{pa:dd/MM/yyyy} – {pb:dd/MM/yyyy}",
            revenueKpi = Kpi(totalRevenue, prior),
            ordersKpi = Kpi(orders.Count, prev.Count),
            aovKpi = Kpi(totalRevenue / Math.Max(1, orders.Count), prior / Math.Max(1, prev.Count)),
            soldProductsKpi = Kpi(qty, before.Sum(x => x.Item.Quantity)),
            weeklyData,
            bestPeriodLabel = best.label,
            bestPeriodShare = Ratio(best.revenue, totalRevenue),
            bestPeriodOrders = best.orderCount,
            categoryRevenues,
            channelRevenues,
            channelDonutGradient = gradient.Length == 0 ? "none" : "conic-gradient(" + string.Join(",", gradient) + ")",
            totalRevenue,
            topProducts,
            topProductsSold = topProducts.Sum(x => x.soldQuantity),
            topProductsRevenue,
            topProductsShare = Ratio(topProductsRevenue, totalRevenue),
            smartInsights = urgent.Select(x => new { type = "WARNING", badgeText = x.StatusText, iconClass = "bi-box", title = x.ProductName, description = x.Recommendation, actionLabel = "Xem kho", actionUrl = "/admin/inventory" }),
            grossRevenue,
            discountAmount,
            netRevenue = totalRevenue,
            discountRate = Ratio(discountAmount, grossRevenue),
            itemsPerOrder = (decimal)qty / Math.Max(1, orders.Count),
            sizeShares = sold.GroupBy(x => x.Item.Size).Select(g => new { size = g.Key, quantity = g.Sum(x => x.Item.Quantity), share = Ratio(g.Sum(x => x.Item.Quantity), qty) }),
            colorShares = sold.GroupBy(x => x.Item.Color).Select(g => new { color = g.Key, quantity = g.Sum(x => x.Item.Quantity), share = Ratio(g.Sum(x => x.Item.Quantity), qty), hexColor = Colors.GetValueOrDefault(g.Key, "#888888") }),
            totalLowStockCount = stocks.Count(x => x.CurrentStock is> 0 and <= 5),
            totalOutOfStockCount = stocks.Count(x => x.CurrentStock == 0),
            urgentLowStockItems = urgent
        };
    }

    [Authorize(Roles = Staff), HttpGet("admin/statistics/export")]
    public object Export(DateOnly? startDate, DateOnly? endDate)
    {
        var(a, b) = Range(startDate, endDate);
        var orders = Period(a, b).Where(Counted).ToList();
        using var book = new XLWorkbook();
        book.AddWorksheet("Doanh thu").Cell(1, 1).InsertTable(orders.Select(o => new { o.OrderCode, o.Status, o.Subtotal, o.DiscountAmount, o.TotalAmount }));
        book.AddWorksheet("Sản phẩm").Cell(1, 1).InsertTable(SoldItems(orders).Select(x => new { x.Item.ProductName, x.Item.Color, x.Item.Size, x.Item.Quantity, x.Amount }));
        book.AddWorksheet("Tồn kho").Cell(1, 1).InsertTable(Stocks().Select(s => new { s.ProductName, s.CategoryName, s.CurrentStock }));
        return Excel(book, "Statistics");
    }
}
