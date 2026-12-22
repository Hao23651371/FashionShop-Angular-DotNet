using FashionShop.Application;
using FashionShop.Domain;
using Microsoft.EntityFrameworkCore;

namespace FashionShop.Infrastructure;

public sealed partial class ShopRepository
{
    public List<CartLineData> VisibleCartLines(long userId) => (from i in VisibleCart(userId)
             join v in Db.ProductVariants on i.VariantId equals v.Id
             join p in Db.Products on v.ProductId equals p.Id
             orderby i.AddedAt descending
             select new CartLineData(i.Id, p, v, i.Quantity)).ToList();

    public CartItem? CartItem(long userId, long variantId) => Db.CartItems.SingleOrDefault(i => i.UserProfileId == userId && i.VariantId == variantId);

    public void ClearCart(long userId) => Db.CartItems.Where(i => i.UserProfileId == userId).ExecuteDelete();

    public int CouponUses(long userId, long couponId) => Db.Orders.Count(o => o.UserProfileId == userId && o.CouponId == couponId && o.Status != "CANCELLED");

    public Coupon? FindCouponCode(string code) => Db.Coupons.SingleOrDefault(c => c.Code == code);

    public ProductVariant? FirstAvailableVariant(long? productId) => Db.ProductVariants.Where(v => v.ProductId == productId && v.Status == "ACTIVE" && v.StockQuantity > 0).OrderBy(v => v.Id).FirstOrDefault();

    public List<Coupon> ActiveCoupons(DateTime now) => Db.Coupons.Where(c => c.Status == "ACTIVE" && c.StartDate <= now && c.EndDate >= now).ToList();

    public Orders? IdempotentOrder(long userId, string key) => Db.Orders.SingleOrDefault(x => x.UserProfileId == userId && x.IdempotencyKey == key);

    public ShippingAddress? UserAddress(long userId, long? addressId) => Addresses(userId).SingleOrDefault(a => a.Id == addressId);

    public void DeletePurchasedCartItems(long userId, long[] purchasedIds) => Db.CartItems.Where(i => i.UserProfileId == userId && purchasedIds.Contains(i.Id)).ExecuteDelete();
}
