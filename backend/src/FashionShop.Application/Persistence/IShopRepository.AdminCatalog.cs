using FashionShop.Domain;

namespace FashionShop.Application;

public partial interface IShopRepository
{
    int CategoryProductCount(long categoryId);
    List<Category> AllCategories();
    int TotalProducts();
    bool CategoryNameExists(long id, string name);
    List<Product> ProductsInCategory(long categoryId);
    bool CategoryHasProducts(long id);
    List<Coupon> CouponsForCategory(long id);
    List<ProductStock> ProductsWithStock();
    List<ProductSku> ProductSkus();
    int VisibleCategoryCount();
    List<Category> FormCategories(string mode);
    List<ProductVariant> AllProductVariants(long productId);
    long[] ProductVariantIds(long id);
    bool VariantsHaveOrders(long[] ids);
    void DeleteProductDependents(long id, long[] ids);
}
