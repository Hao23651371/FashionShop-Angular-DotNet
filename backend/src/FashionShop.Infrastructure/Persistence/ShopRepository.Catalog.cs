using FashionShop.Application;
using FashionShop.Domain;
using Microsoft.EntityFrameworkCore;

namespace FashionShop.Infrastructure;

public sealed partial class ShopRepository
{
    public List<CategoryListing> VisibleCategories() => Db.Categories.Where(c => c.Status == "VISIBLE").OrderBy(c => c.Name).Select(c => new CategoryListing(c.Id, c.Name)).ToList();

    public Dictionary<long, string> CategoryNames() => Db.Categories.ToDictionary(c => c.Id, c => c.Name);

    public List<ProductVariant> ProductVariants(long productId, bool admin) => Db.ProductVariants.Where(v => v.ProductId == productId && (admin || v.Status == "ACTIVE")).OrderBy(v => v.Id).ToList();

    public List<string> ProductImages(long productId) => Db.ProductImages.Where(i => i.ProductId == productId).OrderBy(i => i.DisplayOrder).Select(i => i.ImageUrl).ToList();

    public List<Product> VisibleProducts(long? categoryId = null, string? gender = null, bool sale = false)
    {
        var q = Visible;
        if (categoryId > 0)
            q = q.Where(p => p.CategoryId == categoryId);
        if (gender is "MALE" or "FEMALE" or "UNISEX")
            q = q.Where(p => p.Gender == gender || p.Gender == "UNISEX");
        if (sale)
            q = q.Where(p => p.SalePrice > 0 && p.SalePrice < p.Price);
        return q.ToList();
    }

    public Product? VisibleProduct(long id) => Visible.SingleOrDefault(x => x.Id == id);

    public List<Product> RelatedProducts(long categoryId, long id) => Visible.Where(x => x.CategoryId == categoryId && x.Id != id).Take(4).ToList();

    public bool IsWishlisted(long userId, long productId) => Db.WishlistItems.Any(x => x.UserProfileId == userId && x.ProductId == productId);

    public List<Coupon> AvailableSaleCoupons(DateTime now) => Db.Coupons.Where(c => c.Status == "ACTIVE" && c.StartDate <= now && c.EndDate >= now && c.UsedCount < c.Quantity).ToList();

    public List<Product> LikedProducts(long userId) => Liked(userId).ToList();

    public int LikedCount(long userId) => Liked(userId).Count();

    public WishlistItem? WishlistItem(long userId, long productId) => Db.WishlistItems.SingleOrDefault(i => i.UserProfileId == userId && i.ProductId == productId);

    public void DeleteWishlist(long userId, long? productId = null) => Db.WishlistItems.Where(i => i.UserProfileId == userId && (productId == null || i.ProductId == productId)).ExecuteDelete();
}
