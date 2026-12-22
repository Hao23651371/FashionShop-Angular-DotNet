using FashionShop.Domain;
using static FashionShop.Application.Formatting;

namespace FashionShop.Application;

public sealed partial class CatalogService
{

    public object Settings() => new
    {
        applicationName = "FashionShop",
        timezone = "Asia/Ho_Chi_Minh",
        currency = "VND",
        shippingFee = 30000
    };
    object CouponRow(Coupon c)
    {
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
            applicableCategoryName = c.ApplicableCategoryId is long id ? Data.Find<Category>(id)?.Name : null,
            startDate = c.StartDate.Local(),
            endDate = c.EndDate.Local(),
            c.Status,
            computedStatus = State(c),
            totalDiscountAmount = Data.CouponDiscountTotal(c.Id),
            totalRevenueGenerated = Data.CouponRevenueTotal(c.Id)
        };
    }

    static string State(Coupon c) => c.Status != "ACTIVE" ? "PAUSED" : c.EndDate < Now || c.UsedCount >= c.Quantity ? "EXPIRED" : c.StartDate > Now ? "UPCOMING" : "ACTIVE";

    public object Coupons(string? keyword, string? status)
    {
        var all = Data.AllCouponsDescending();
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
                totalDiscountAmount = Data.CouponDiscountTotal(),
                totalRevenueGenerated = Data.CouponRevenueTotal()
            }
        };
    }

    public record CouponInput(string? Code, string Name, string? Description, string DiscountType, decimal DiscountValue, decimal? MaxDiscount, decimal? MinOrderValue, int Quantity, long? CategoryId, DateTime StartDate, DateTime EndDate, int PerUserLimit = 1, string TargetCustomerType = "ALL");
    static DateTime Stamp(DateTime d) => d.Kind == DateTimeKind.Unspecified ? DateTime.SpecifyKind(d.AddHours(-7), DateTimeKind.Utc) : d.ToUniversalTime();

    public object CreateCoupon(CouponInput r) => CouponRow(WriteCoupon(new(), r));

    public object EditCoupon(long id, CouponInput r) => CouponRow(WriteCoupon(Get(Data.Find<Coupon>(id)), r));
    Coupon WriteCoupon(Coupon c, CouponInput r)
    {
        Check(r.Name.Trim().Length is> 0 and <= 150 && r.Quantity >= 1 && r.PerUserLimit >= 1 && Stamp(r.EndDate) >= Stamp(r.StartDate));
        Check(r.DiscountType is "PERCENT" or "FIXED_AMOUNT" or "FREESHIP" && r.TargetCustomerType is "ALL" or "VIP" or "NEW_CUSTOMER");
        Check(r.DiscountValue >= 0 && r.MaxDiscount is not < 0 && r.MinOrderValue is not < 0 && (r.DiscountType != "PERCENT" || r.DiscountValue <= 100));
        if (r.CategoryId != null)
            Get(Data.Find<Category>(r.CategoryId.Value));
        if (c.Id == 0)
        {
            Check(r.Code?.Trim().Length is> 0 and <= 50);
            c.Code = r.Code!.Trim().ToUpperInvariant();
            c.Status = "ACTIVE";
            Data.Add(c);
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
        Data.SaveChanges();
        return c;
    }

    public object ToggleCoupon(long id)
    {
        var c = Get(Data.Find<Coupon>(id));
        c.Status = c.Status == "ACTIVE" ? "PAUSED" : "ACTIVE";
        Data.SaveChanges();
        return CouponRow(c);
    }

    public object DeleteCoupon(long id)
    {
        var c = Get(Data.Find<Coupon>(id));
        if (c.UsedCount == 0)
        {
            foreach (var o in Data.OrdersForCoupon(id))
                o.CouponId = null;
            Data.Remove(c);
        }
        else
            c.Status = "DISABLED";
        Data.SaveChanges();
        return new
        {
            action = c.UsedCount == 0 ? "DELETED" : "DISABLED",
            message = "Đã xử lý mã"
        };
    }

    public ShopFile ExportCoupons()
    {
        var bytes = reportGenerator.Coupons(Data.AllCoupons(), State);
        return new ShopFile(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Coupons.xlsx");
    }
}
