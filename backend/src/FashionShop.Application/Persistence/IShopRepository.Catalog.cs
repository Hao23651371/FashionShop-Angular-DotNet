using FashionShop.Domain;

namespace FashionShop.Application;

public partial interface IShopRepository
{
    List<CategoryListing> VisibleCategories();
    Dictionary<long, string> CategoryNames();
    List<ProductVariant> ProductVariants(long productId, bool admin);
    List<string> ProductImages(long productId);
    List<Product> VisibleProducts(long? categoryId = null, string? gender = null, bool sale = false);
    Product? VisibleProduct(long id);
    List<Product> RelatedProducts(long categoryId, long id);
    bool IsWishlisted(long userId, long productId);
    List<Coupon> AvailableSaleCoupons(DateTime now);
    List<Product> LikedProducts(long userId);
    int LikedCount(long userId);
    WishlistItem? WishlistItem(long userId, long productId);
    void DeleteWishlist(long userId, long? productId = null);
}
