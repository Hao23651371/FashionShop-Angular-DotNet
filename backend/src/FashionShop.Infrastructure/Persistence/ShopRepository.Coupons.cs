using FashionShop.Application;
using FashionShop.Domain;
using Microsoft.EntityFrameworkCore;

namespace FashionShop.Infrastructure;

public sealed partial class ShopRepository
{
    public decimal CouponDiscountTotal(long? couponId = null) => Db.Orders.Where(o => o.CouponId != null && (couponId == null || o.CouponId == couponId) && o.Status != "CANCELLED").Sum(o => o.DiscountAmount);

    public decimal CouponRevenueTotal(long? couponId = null) => Db.Orders.Where(o => o.CouponId != null && (couponId == null || o.CouponId == couponId) && o.Status != "CANCELLED").Sum(o => o.TotalAmount);

    public List<Coupon> AllCouponsDescending() => Db.Coupons.OrderByDescending(c => c.Id).ToList();

    public List<Orders> OrdersForCoupon(long id) => Db.Orders.Where(o => o.CouponId == id).ToList();

    public List<Coupon> AllCoupons() => Db.Coupons.ToList();
}
