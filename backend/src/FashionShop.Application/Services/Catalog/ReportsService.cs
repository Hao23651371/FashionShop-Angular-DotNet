using FashionShop.Domain;
using static FashionShop.Application.Formatting;
using System.Text.Json;
using System.Globalization;

namespace FashionShop.Application;

public sealed partial class CatalogService
{
    public record ReportInput(DateOnly? Date, string? AiAnalysis);
    record Share(string Label, int Quantity, decimal Amount, decimal Percent, string Color);
    static IEnumerable<Share> Shares(IEnumerable<(string label, int qty, decimal amount)> rows)
    {
        var groups = rows.GroupBy(x => x.label).ToList();
        var sum = groups.Sum(g => g.Sum(x => x.qty));
        return groups.Select((g, i) => new Share(g.Key, g.Sum(x => x.qty), g.Sum(x => x.amount), Ratio(g.Sum(x => x.qty), sum), new[] { "#27565b", "#d89150", "#576ea8", "#966591" }[i % 4]));
    }

    public object Daily(DateOnly? date)
    {
        var d = date ?? Today;
        Check(d.Year is> 1 and < 9999);
        var all = Period(d, d);
        var valid = Period(d.AddDays(-6), d).Where(o => o.Status != "CANCELLED").ToList();
        var rows = valid.Where(o => Day(o) == d).ToList();
        var orderCount = rows.Count;
        var week = SoldItems(valid);
        var sold = week.Where(x => Day(x.Order) == d).ToList();
        var revenue = rows.Sum(o => o.TotalAmount);
        var grossRevenue = rows.Sum(o => o.Subtotal);
        var discountAmount = rows.Sum(o => o.DiscountAmount);
        var yesterday = valid.Where(o => Day(o) == d.AddDays(-1)).Sum(o => o.TotalAmount);
        var soldProducts = sold.Sum(x => x.Item.Quantity);
        var averageOrderValue = revenue / Math.Max(1, orderCount);
        var stocks = Stocks();
        var levels = stocks.ToDictionary(x => x.ProductId, x => x.CurrentStock);
        var urgentStockItems = stocks.Where(x => x.CurrentStock <= 5).OrderBy(x => x.CurrentStock).Take(8).ToList();
        var slowMovingItems = stocks.Where(x => x.CurrentStock >= 20 && !week.Any(s => s.Product.Id == x.ProductId)).OrderByDescending(x => x.CurrentStock).Take(5);
        var topProducts = sold.GroupBy(x => x.Product.Id).OrderByDescending(g => g.Sum(x => x.Item.Quantity)).Take(5).Select((g, i) =>
        {
            var amount = g.Sum(x => x.Amount);
            var currentStock = levels.GetValueOrDefault(g.Key);
            var prev = week.Where(x => Day(x.Order) == d.AddDays(-1) && x.Product.Id == g.Key).Sum(x => x.Amount);
            return new
            {
                rank = i + 1,
                productName = g.First().Item.ProductName,
                categoryName = Names[g.First().Product.CategoryId],
                soldQuantity = g.Sum(x => x.Item.Quantity),
                revenue = amount,
                revenueShare = Ratio(amount, revenue),
                growthVsYesterday = prev == 0 ? (decimal? )null : Growth(amount, prev),
                currentStock,
                stockStatus = currentStock == 0 ? "OUT" : currentStock <= 5 ? "LOW" : "OK"
            };
        }).ToList();
        var trend7Days = Enumerable.Range(-6, 7).Select(i =>
        {
            var day = d.AddDays(i);
            var list = valid.Where(o => Day(o) == day).ToList();
            return new
            {
                label = day.ToString("dd/MM"),
                revenue = list.Sum(o => o.TotalAmount),
                orders = list.Count,
                today = i == 0
            };
        }).ToList();
        var executiveSummary = new[]
        {
            $"{orderCount} đơn hợp lệ, {soldProducts} sản phẩm",
            $"Doanh thu {Money(revenue)}",
            $"{all.Count - orderCount} đơn hủy"};
        return new
        {
            reportDate = d.ToString("dd/MM/yyyy"),
            reportDateIso = d,
            weekday = d.ToString("dddd", CultureInfo.GetCultureInfo("vi-VN")),
            orderCount,
            totalOrders = all.Count,
            soldProducts,
            revenue,
            formattedRevenue = Money(revenue),
            generatedAt = Now.Local().ToString("HH:mm:ss dd/MM/yyyy"),
            yesterday,
            averagePreviousWeek = (valid.Where(o => Day(o) < d).Sum(o => o.TotalAmount)
                + Period(d.AddDays(-7), d.AddDays(-7)).Where(o => o.Status != "CANCELLED").Sum(o => o.TotalAmount)) / 7,
            yesterdayOrders = valid.Count(o => Day(o) == d.AddDays(-1)),
            confirmedOrders = rows.Count(o => o.Status == "CONFIRMED"),
            shippingFees = rows.Sum(o => o.ShippingFee),
            grossRevenue,
            formattedGrossRevenue = Money(grossRevenue),
            discountAmount,
            formattedDiscountAmount = Money(discountAmount),
            discountRate = Ratio(discountAmount, grossRevenue),
            averageOrderValue,
            formattedAov = Money(averageOrderValue),
            itemsPerOrder = (decimal)soldProducts / Math.Max(1, orderCount),
            revenueGrowthVsYesterday = yesterday == 0 ? (decimal? )null : Growth(revenue, yesterday),
            pendingOrders = rows.Count(o => o.Status == "PENDING"),
            overduePendingOrders = rows.Count(o => o.Status == "PENDING" && o.CreatedAt < Now.AddHours(-2)),
            completedOrders = rows.Count(o => o.Status == "COMPLETED"),
            shippingOrders = rows.Count(o => o.Status == "SHIPPING"),
            cancelledOrders = all.Count - orderCount,
            cancelRate = Ratio(all.Count - orderCount, all.Count),
            outOfStockVariants = Data.OutOfStockVariants(),
            lowStockVariants = Data.LowStockVariants(),
            executiveSummary,
            topProducts,
            urgentStockItems,
            slowMovingItems,
            insights = urgentStockItems.Select(x => new { level = "WARNING", group = "Kho", title = x.ProductName, detail = x.StatusText, action = x.Recommendation }),
            trend7Days,
            paymentChannels = Shares(rows.Select(o => (o.PaymentMethod, 1, o.TotalAmount))),
            sizes = Shares(sold.Select(x => (x.Item.Size, x.Item.Quantity, x.Amount))),
            colors = Shares(sold.Select(x => (x.Item.Color, x.Item.Quantity, x.Amount))),
            aiContext = JsonSerializer.Serialize(new { d, executiveSummary, trend7Days, topProducts, urgentStockItems })
        };
    }

    JsonElement Report(DateOnly? date) => JsonSerializer.SerializeToElement(Daily(date), JsonSerializerOptions.Web);
    async Task<string> Analyze(JsonElement report)
    {
        var prompt = "Phân tích ngắn gọn bằng tiếng Việt và đề xuất hành động cho cửa hàng. Chỉ dùng dữ liệu sau: " + report.GetProperty("aiContext").GetString();
        var result = await Gemini(prompt);
        if (string.IsNullOrWhiteSpace(result))
            throw new Fault(503, "Gemini không khả dụng");
        return result;
    }

    public async Task<object> Analysis(ReportInput r)
    {
        var report = Report(r.Date);
        return new
        {
            reportDate = report.GetProperty("reportDate").GetString(),
            aiAnalysis = await Analyze(report)
        };
    }

    public Task<ShopFile> Inline(DateOnly? date, string? aiAnalysis) => Pdf(new(date, aiAnalysis), false);
    public Task<ShopFile> Download(ReportInput r) => Pdf(r, true);
    async Task<ShopFile> Pdf(ReportInput r, bool download)
    {
        var report = Report(r.Date);
        var note = r.AiAnalysis;
        if (string.IsNullOrWhiteSpace(note))
        {
            try
            {
                note = await Analyze(report);
            }
            catch (Exception ex)when (ex is HttpRequestException or TaskCanceledException or Fault or JsonException)
            {
                note = null;
            }
        }

        var date = report.GetProperty("reportDateIso").Deserialize<DateOnly>();
        var orders = Period(date, date).OrderBy(o => o.CreatedAt).ToList();
        var ids = orders.Select(o => o.Id).ToArray();
        var items = Data.ReportOrderItems(ids);
        var appendix = orders.Select(o => new[] {
            o.OrderCode, o.CreatedAt.Local().ToString("HH:mm"), o.RecipientName,
            string.Join("; ", items[o.Id].Select(i => $"{i.ProductName} ({i.Color}/{i.Size}) ×{i.Quantity}")),
            Money(o.TotalAmount), reportGenerator.Label(o.PaymentMethod), reportGenerator.Label(o.Status)
        }).ToList();
        var stock = Data.ReportStockRows().Select(x => new[] { x.Name, $"{x.Color} / {x.Size}", x.Category, x.StockQuantity.ToString(),
            x.StockQuantity == 0 ? "Hết hàng" : "Sắp hết" }).ToList();
        var bytes = reportGenerator.Daily(report, note, stock, appendix);
        return download ? new ShopFile(bytes, "application/pdf", $"BaoCao_FashionShop_{date:yyyy-MM-dd}.pdf") : new ShopFile(bytes, "application/pdf");
    }
}
