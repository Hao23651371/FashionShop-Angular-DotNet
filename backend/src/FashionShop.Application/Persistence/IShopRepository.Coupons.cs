using FashionShop.Domain;

namespace FashionShop.Application;

public partial interface IShopRepository
{
    decimal CouponDiscountTotal(long? couponId = null);
    decimal CouponRevenueTotal(long? couponId = null);
    List<Coupon> AllCouponsDescending();
    List<Orders> OrdersForCoupon(long id);
    List<Coupon> AllCoupons();
}
