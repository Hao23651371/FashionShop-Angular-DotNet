using FashionShop.Application;
using FashionShop.Domain;
using Microsoft.EntityFrameworkCore;

namespace FashionShop.Infrastructure;

public sealed partial class ShopRepository
{
    public int CategoryProductCount(long categoryId) => Db.Products.Count(p => p.CategoryId == categoryId);

    public List<Category> AllCategories() => Db.Categories.OrderByDescending(x => x.Id).ToList();

    public int TotalProducts() => Db.Products.Count();

    public bool CategoryNameExists(long id, string name) => Db.Categories.Any(x => x.Id != id && x.Name.ToLower() == name.ToLower());

    public List<Product> ProductsInCategory(long categoryId) => Db.Products.Where(x => x.CategoryId == categoryId).ToList();

    public bool CategoryHasProducts(long id) => Db.Products.Any(p => p.CategoryId == id);

    public List<Coupon> CouponsForCategory(long id) => Db.Coupons.Where(x => x.ApplicableCategoryId == id).ToList();

    public List<ProductStock> ProductsWithStock() => Db.Products.OrderByDescending(p => p.Id).Select(p => new ProductStock(p, Db.ProductVariants.Where(v => v.ProductId == p.Id && v.Status == "ACTIVE").Sum(v => v.StockQuantity))).ToList();

    public List<ProductSku> ProductSkus() => Db.ProductVariants.Select(v => new ProductSku(v.ProductId, v.Sku)).ToList();

    public int VisibleCategoryCount() => Db.Categories.Count(c => c.Status == "VISIBLE");

    public List<Category> FormCategories(string mode) => Db.Categories.Where(c => mode == "edit" || c.Status == "VISIBLE").ToList();

    public List<ProductVariant> AllProductVariants(long productId) => Db.ProductVariants.Where(v => v.ProductId == productId).ToList();

    public long[] ProductVariantIds(long id) => Db.ProductVariants.Where(v => v.ProductId == id).Select(v => v.Id).ToArray();

    public bool VariantsHaveOrders(long[] ids) => Db.OrderItems.Any(i => ids.Contains(i.VariantId));

    public void DeleteProductDependents(long id, long[] ids)
    {
        Db.WishlistItems.Where(x => x.ProductId == id).ExecuteDelete();
        Db.CartItems.Where(x => ids.Contains(x.VariantId)).ExecuteDelete();
        Db.History.Where(x => ids.Contains(x.VariantId)).ExecuteDelete();
        Db.ProductImages.Where(x => x.ProductId == id).ExecuteDelete();
        Db.ProductVariants.Where(x => x.ProductId == id).ExecuteDelete();
    }
}
