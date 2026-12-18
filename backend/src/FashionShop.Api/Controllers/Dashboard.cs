using Microsoft.AspNetCore.Authorization;

public sealed partial class CatalogController
{
    static DateOnly Today => DateOnly.FromDateTime(Now.Local());

    static DateOnly Day(Orders o) => DateOnly.FromDateTime(o.CreatedAt.Local());
    static decimal Ratio(decimal value, decimal total) => total == 0 ? 0 : decimal.Round(value / total * 100, 2);
    static decimal Growth(decimal value, decimal before) => before == 0 ? (value > 0 ? 100 : 0) : Ratio(value - before, before);
    static bool Counted(Orders o) => o.Status is "CONFIRMED" or "SHIPPING" or "COMPLETED" or "PROCESSING" or "DELIVERED";
    static decimal Revenue(IEnumerable<Orders> rows) => rows.Where(Counted).Sum(o => o.TotalAmount);
    public record TargetInput(decimal MonthlyTarget, string? HighlightNote, int? TargetMonth, int? TargetYear);
    [Authorize(Roles = Staff), HttpPut("admin/dashboard/target")]
    public object Target(TargetInput r)
    {
        var targetMonth = r.TargetMonth ?? Today.Month;
        var targetYear = r.TargetYear ?? Today.Year;
        Check(targetMonth is >= 1 and <= 12 && targetYear is >= 2020 and < 9999 && r.MonthlyTarget >= 0);
        int id = targetYear * 100 + targetMonth;
        Check(id >= Today.Year * 100 + Today.Month);
        var t = Db.Targets.Find(id) ?? new MonthlyTarget
        {
            Id = id
        };
        t.Amount = r.MonthlyTarget;
        t.Note = r.HighlightNote;
        Db.Update(t);
        if (!Db.Targets.Any(x => x.Id == id))
            Db.Entry(t).State = EntityState.Added;
        Db.SaveChanges();
        return new
        {
            r.MonthlyTarget,
            r.HighlightNote,
            targetMonth,
            targetYear,
            message = "Đã lưu mục tiêu"
        };
    }

    record Pipeline(int TotalOrders, int CompletedCount, int ProcessingCount, int ShippingCount, int CancelledCount)
    {
        public decimal CompletedPercent => Ratio(CompletedCount, TotalOrders);
        public decimal ProcessingPercent => Ratio(ProcessingCount, TotalOrders);
        public decimal ShippingPercent => Ratio(ShippingCount, TotalOrders);
        public decimal CancelledPercent => Ratio(CancelledCount, TotalOrders);
    }

    static Pipeline Pipe(IEnumerable<Orders> rows)
    {
        var a = rows.ToList();
        return new(a.Count, a.Count(o => o.Status == "COMPLETED"), a.Count(o => o.Status is "PENDING" or "CONFIRMED" or "PROCESSING"), a.Count(o => o.Status == "SHIPPING"), a.Count(o => o.Status == "CANCELLED"));
    }

    record Sold(Orders Order, OrderItem Item, ProductVariant Variant, Product Product)
    {
        public decimal Amount => Item.UnitPrice * Item.Quantity;
    }

    List<Sold> SoldItems(IEnumerable<Orders> orders)
    {
        var map = orders.ToDictionary(o => o.Id);
        var ids = map.Keys.ToArray();
        var rows = (
            from i in Db.OrderItems
            join v in Db.ProductVariants on i.VariantId equals v.Id
            join p in Db.Products on v.ProductId equals p.Id
            where ids.Contains(i.OrderId)select new
            {
                i,
                v,
                p
            }

        ).ToList();
        return rows.Select(x => new Sold(map[x.i.OrderId], x.i, x.v, x.p)).ToList();
    }

    [Authorize(Roles = Staff), HttpGet("admin/dashboard")]
    public object Dashboard(DateOnly? date, int? month, int? year)
    {
        var day = date ?? Today;
        var selectedYear = year ?? day.Year;
        var m = month ?? day.Month;
        Check(selectedYear is >= 2020 and < 9999 && m is >= 1 and <= 12);
        var first = new DateOnly(selectedYear, m, 1);
        var all = Db.Orders.AsNoTracking().OrderByDescending(o => o.CreatedAt).ToList();
        var today = all.Where(o => Day(o) == day).ToList();
        var months = Enumerable.Range(1, 12).ToArray();
        var annual = all.Where(o => Day(o).Year == selectedYear).ToList();
        var current = annual.Where(o => Day(o).Month == m).ToList();
        var last = all.Where(o => Day(o) >= first.AddMonths(-1) && Day(o) < first).ToList();
        var totalRevenue = Revenue(current);
        var revenueGrowthRate = Growth(totalRevenue, Revenue(last));
        var successfulOrders = current.Count(Counted);
        var ordersGrowthRate = Growth(successfulOrders, last.Count(Counted));
        var targets = Db.Targets.ToDictionary(t => t.Id);
        var monthlyProgressList = months.Select(i =>
        {
            var id = selectedYear * 100 + i;
            var cmp = id - (Today.Year * 100 + Today.Month);
            var rows = annual.Where(o => Day(o).Month == i).ToList();
            var targetAmount = targets.GetValueOrDefault(id)?.Amount ?? 0;
            var actualRevenue = Revenue(rows);
            var achievedPercent = Ratio(actualRevenue, targetAmount);
            return new
            {
                month = i,
                year = selectedYear,
                monthLabel = "Tháng " + i,
                targetAmount,
                hasTarget = targetAmount > 0,
                actualRevenue,
                achievedPercent,
                achievedPercentClamped = Math.Min(100, achievedPercent),
                ordersCount = rows.Count(Counted),
                statusText = targetAmount == 0 ? "Chưa đặt" : achievedPercent >= 100 ? "Đạt" : "Chưa đạt",
                badgeClass = achievedPercent >= 100 ? "success" : "secondary",
                isPastMonth = cmp < 0,
                isCurrentMonth = cmp == 0,
                isFutureMonth = cmp > 0,
                canEditTarget = cmp >= 0
            };
        }).ToList();
        var t = monthlyProgressList[m - 1];
        var topProducts = SoldItems(current.Where(Counted)).GroupBy(x => x.Product.Id).OrderByDescending(g => g.Sum(x => x.Amount)).ThenBy(g => g.Key).Take(5).Select((g, i) =>
        {
            var x = g.First();
            var revenue = g.Sum(z => z.Amount);
            return new
            {
                rank = i + 1,
                productId = g.Key,
                productName = x.Item.ProductName,
                x.Variant.Sku,
                categoryName = Names[x.Product.CategoryId],
                x.Product.ImageUrl,
                soldQuantity = g.Sum(z => z.Item.Quantity),
                x.Item.UnitPrice,
                revenue,
                sharePercent = Ratio(revenue, totalRevenue)
            };
        }).ToList();
        var week = Enumerable.Range(-6, 7).Select(i => day.AddDays(i)).ToList();
        var hours = Enumerable.Range(0, 24).ToList();
        var byHour = today.ToLookup(o => o.CreatedAt.Local().Hour);
        var todayPipeline = Pipe(today);
        return new
        {
            todayFormatted = Today.ToString("dd/MM/yyyy"),
            currentFilterDate = day.ToString("dd/MM/yyyy"),
            currentUserName = Get(Db.UserProfiles.Find(Uid)).FullName,
            userRole = User.FindFirst("role")?.Value,
            totalRevenue,
            revenueGrowthRate,
            revenueGrowthRateText = revenueGrowthRate + "%",
            monthlyTarget = t.targetAmount,
            hasMonthlyTarget = t.hasTarget,
            targetAchievedPercent = t.achievedPercent,
            targetAchievedPercentClamped = t.achievedPercentClamped,
            targetMonth = m,
            targetYear = selectedYear,
            canEditActiveTarget = t.canEditTarget,
            successfulOrders,
            ordersGrowthRate,
            ordersGrowthRateText = ordersGrowthRate + "%",
            fulfillmentRate = Ratio(all.Count(o => o.Status == "COMPLETED"), all.Count),
            topProducts,
            totalTopProductsSold = topProducts.Sum(p => p.soldQuantity),
            chartLabels = monthlyProgressList.Select(x => x.monthLabel),
            chartRevenues = monthlyProgressList.Select(x => x.actualRevenue),
            chartOrders = monthlyProgressList.Select(x => x.ordersCount),
            peakMonthNote = monthlyProgressList.MaxBy(x => x.actualRevenue)!.monthLabel,
            todayPipeline,
            weekPipeline = Pipe(all.Where(o => week.Contains(Day(o)))),
            monthPipeline = Pipe(current),
            yearPipeline = Pipe(annual),
            allPipeline = Pipe(all),
            totalOrdersToday = today.Count,
            todayPipeline.CompletedCount,
            todayPipeline.CompletedPercent,
            todayPipeline.ProcessingCount,
            todayPipeline.ProcessingPercent,
            todayPipeline.ShippingCount,
            todayPipeline.ShippingPercent,
            todayPipeline.CancelledCount,
            todayPipeline.CancelledPercent,
            selectedYear,
            availableYears = all.Select(o => Day(o).Year).Append(Today.Year).Append(selectedYear).Distinct().OrderDescending(),
            monthlyProgressList,
            pendingOrders = all.Where(o => o.Status == "PENDING").Select(o => new { o.Id, o.OrderCode, o.RecipientName, phone = o.RecipientPhone, o.TotalAmount, o.PaymentMethod, canConfirm = o.Status == "PENDING" && !OrderLifecycle.WaitingForWallet(o), createdAtFormatted = o.CreatedAt.Local().ToString("dd/MM/yyyy HH:mm") }),
            hourlyLabels = hours.Select(i => i + ":00"),
            hourlyOrders = hours.Select(i => byHour[i].Count()),
            hourlyPendingOrders = hours.Select(i => byHour[i].Count(o => o.Status == "PENDING")),
            hourlyConfirmedOrders = hours.Select(i => byHour[i].Count(Counted)),
            hourlyRevenues = hours.Select(i => byHour[i].Where(o => o.Status != "CANCELLED").Sum(o => o.TotalAmount)),
            weeklyLabels = week.Select(d => d.ToString("dd/MM")),
            weeklyRevenues = week.Select(d => Revenue(all.Where(o => Day(o) == d))),
            weeklyOrders = week.Select(d => all.Count(o => Day(o) == d && Counted(o))),
            todayPendingOrdersCount = today.Count(o => o.Status == "PENDING"),
            todayConfirmedOrdersCount = today.Count(Counted),
            todayTotalRevenue = today.Where(o => o.Status != "CANCELLED").Sum(o => o.TotalAmount),
            todayOrders = today.Select(o => new { o.Id, o.OrderCode, o.RecipientName, phone = o.RecipientPhone, o.TotalAmount, o.PaymentMethod, canConfirm = o.Status == "PENDING" && !OrderLifecycle.WaitingForWallet(o), o.Status, statusNameVi = o.Status, statusBadgeClass = o.Status.ToLowerInvariant(), hourSlot = o.CreatedAt.Local().Hour, timeFormatted = o.CreatedAt.Local().ToString("HH:mm"), dateTimeFormatted = o.CreatedAt.Local().ToString("dd/MM/yyyy HH:mm"), isPending = o.Status == "PENDING" })
        };
    }
}
