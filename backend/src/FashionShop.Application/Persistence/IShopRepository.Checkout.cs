using FashionShop.Domain;

namespace FashionShop.Application;

public partial interface IShopRepository
{
    List<CartLineData> VisibleCartLines(long userId);
    CartItem? CartItem(long userId, long variantId);
    void ClearCart(long userId);
    int CouponUses(long userId, long couponId);
    Coupon? FindCouponCode(string code);
    ProductVariant? FirstAvailableVariant(long? productId);
    List<Coupon> ActiveCoupons(DateTime now);
    Orders? IdempotentOrder(long userId, string key);
    ShippingAddress? UserAddress(long userId, long? addressId);
    void DeletePurchasedCartItems(long userId, long[] purchasedIds);
}
