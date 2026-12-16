using Microsoft.AspNetCore.Authorization;
using ClosedXML.Excel;

public sealed partial class CatalogController
{
    [Authorize(Roles = Staff), HttpGet("admin/settings")]
    public object Settings() => new
    {
        applicationName = "FashionShop",
        timezone = "Asia/Ho_Chi_Minh",
        currency = "VND",
        shippingFee = 30000
    };
    object CouponRow(Coupon c)
    {
        var orders = Db.Orders.Where(o => o.CouponId == c.Id && o.Status != "CANCELLED");
        return new
        {
            c.Id,
            c.Code,
            c.Name,
            c.Description,
            c.DiscountType,
            c.DiscountValue,
            c.MaxDiscount,
            c.MinOrderValue,
            c.Quantity,
            c.UsedCount,
            c.PerUserLimit,
            c.TargetCustomerType,
            c.ApplicableCategoryId,
            applicableCategoryName = c.ApplicableCategoryId is long id ? Db.Categories.Find(id)?.Name : null,
            startDate = c.StartDate.Local(),
            endDate = c.EndDate.Local(),
            c.Status,
            computedStatus = State(c),
            totalDiscountAmount = orders.Sum(o => o.DiscountAmount),
            totalRevenueGenerated = orders.Sum(o => o.TotalAmount)
        };
    }

    static string State(Coupon c) => c.Status != "ACTIVE" ? "PAUSED" : c.EndDate < Now || c.UsedCount >= c.Quantity ? "EXPIRED" : c.StartDate > Now ? "UPCOMING" : "ACTIVE";
    [Authorize(Roles = Staff), HttpGet("admin/coupons")]
    public object Coupons(string? keyword, string? status)
    {
        var all = Db.Coupons.OrderByDescending(c => c.Id).ToList();
        var orders = Db.Orders.Where(o => o.CouponId != null && o.Status != "CANCELLED");
        return new
        {
            coupons = all.Where(c => Fold(c.Name + " " + c.Code).Contains(Fold(keyword ?? "")) && (status is null or "ALL" || State(c) == status)).Select(CouponRow),
            stats = new
            {
                totalCoupons = all.Count,
                activeCoupons = all.Count(c => State(c) == "ACTIVE"),
                upcomingCoupons = all.Count(c => State(c) == "UPCOMING"),
                expiredCoupons = all.Count(c => State(c) == "EXPIRED"),
                pausedCoupons = all.Count(c => State(c) == "PAUSED"),
                totalUses = all.Sum(c => c.UsedCount),
                totalQuota = all.Sum(c => c.Quantity),
                totalDiscountAmount = orders.Sum(o => o.DiscountAmount),
                totalRevenueGenerated = orders.Sum(o => o.TotalAmount)
            }
        };
    }

    public record CouponInput(string? Code, string Name, string? Description, string DiscountType, decimal DiscountValue, decimal? MaxDiscount, decimal? MinOrderValue, int Quantity, long? CategoryId, DateTime StartDate, DateTime EndDate, int PerUserLimit = 1, string TargetCustomerType = "ALL");
    static DateTime Stamp(DateTime d) => d.Kind == DateTimeKind.Unspecified ? DateTime.SpecifyKind(d.AddHours(-7), DateTimeKind.Utc) : d.ToUniversalTime();
    [Authorize(Roles = Staff), HttpPost("admin/coupons")]
    public object CreateCoupon(CouponInput r) => StatusCode(201, CouponRow(WriteCoupon(new(), r)));
    [Authorize(Roles = Staff), HttpPut("admin/coupons/{id}")]
    public object EditCoupon(long id, CouponInput r) => CouponRow(WriteCoupon(Get(Db.Coupons.Find(id)), r));
    Coupon WriteCoupon(Coupon c, CouponInput r)
    {
        Check(r.Name.Trim().Length is> 0 and <= 150 && r.Quantity >= 1 && r.PerUserLimit >= 1 && Stamp(r.EndDate) >= Stamp(r.StartDate));
        Check(r.DiscountType is "PERCENT" or "FIXED_AMOUNT" or "FREESHIP" && r.TargetCustomerType is "ALL" or "VIP" or "NEW_CUSTOMER");
        Check(r.DiscountValue >= 0 && r.MaxDiscount is not < 0 && r.MinOrderValue is not < 0 && (r.DiscountType != "PERCENT" || r.DiscountValue <= 100));
        if (r.CategoryId != null)
            Get(Db.Categories.Find(r.CategoryId.Value));
        if (c.Id == 0)
        {
            Check(r.Code?.Trim().Length is> 0 and <= 50);
            c.Code = r.Code!.Trim().ToUpperInvariant();
            c.Status = "ACTIVE";
            Db.Add(c);
        }

        c.Name = r.Name.Trim();
        c.Description = r.Description;
        c.DiscountType = r.DiscountType;
        c.DiscountValue = r.DiscountValue;
        c.MaxDiscount = r.DiscountType == "PERCENT" ? r.MaxDiscount : null;
        c.MinOrderValue = r.MinOrderValue;
        c.Quantity = Math.Max(c.UsedCount, r.Quantity);
        c.PerUserLimit = r.PerUserLimit;
        c.TargetCustomerType = r.TargetCustomerType;
        c.ApplicableCategoryId = r.CategoryId;
        c.StartDate = Stamp(r.StartDate);
        c.EndDate = Stamp(r.EndDate);
        Db.SaveChanges();
        return c;
    }

    [Authorize(Roles = Staff), HttpPatch("admin/coupons/{id}/toggle-status")]
    public object ToggleCoupon(long id)
    {
        var c = Get(Db.Coupons.Find(id));
        c.Status = c.Status == "ACTIVE" ? "PAUSED" : "ACTIVE";
        Db.SaveChanges();
        return CouponRow(c);
    }

    [Authorize(Roles = Staff), HttpDelete("admin/coupons/{id}")]
    public object DeleteCoupon(long id)
    {
        var c = Get(Db.Coupons.Find(id));
        if (c.UsedCount == 0)
        {
            foreach (var o in Db.Orders.Where(o => o.CouponId == id))
                o.CouponId = null;
            Db.Remove(c);
        }
        else
            c.Status = "DISABLED";
        Db.SaveChanges();
        return new
        {
            action = c.UsedCount == 0 ? "DELETED" : "DISABLED",
            message = "Đã xử lý mã"
        };
    }

    FileContentResult Excel(XLWorkbook book, string name)
    {
        using var stream = new MemoryStream();
        book.SaveAs(stream);
        return File(stream.ToArray(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", name + ".xlsx");
    }

    [Authorize(Roles = Staff), HttpGet("admin/coupons/export")]
    public object ExportCoupons()
    {
        using var book = new XLWorkbook();
        var sheet = book.AddWorksheet("Coupon");
        var rows = Db.Coupons.ToList();
        var table = sheet.Cell(1, 1).InsertTable(rows.Select(c => new { c.Code, c.Name, c.DiscountType, c.DiscountValue, c.MaxDiscount, c.MinOrderValue, c.Quantity, c.UsedCount, c.PerUserLimit, c.TargetCustomerType, c.ApplicableCategoryId, start = c.StartDate.Local(), end = c.EndDate.Local(), c.Status, computed = State(c), c.Description }));
        table.ShowTotalsRow = true;
        table.Field("Code").TotalsRowLabel = "Tổng";
        foreach (var name in new[]
        {
            "Quantity",
            "UsedCount"
        }

        )
            table.Field(name).TotalsRowFunction = XLTotalsRowFunction.Sum;
        return Excel(book, "Coupons");
    }
}
