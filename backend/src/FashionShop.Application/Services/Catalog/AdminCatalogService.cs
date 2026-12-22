using FashionShop.Domain;
using static FashionShop.Application.Formatting;

namespace FashionShop.Application;

public sealed partial class CatalogService
{
    object CategoryRow(Category c) => new
    {
        c.Id,
        c.Name,
        c.Status,
        productCount = Data.CategoryProductCount(c.Id)
    };

    public object AdminCategories(string? keyword, string? status)
    {
        var all = Data.AllCategories();
        return new
        {
            paged = Page(all.Where(c => (status is null or "ALL" || c.Status == status) && Fold(c.Name).Contains(Fold(keyword ?? ""))).Select(CategoryRow)),
            categoryCount = all.Count,
            visibleCategoryCount = all.Count(c => c.Status == "VISIBLE"),
            hiddenCategoryCount = all.Count(c => c.Status == "HIDDEN"),
            totalCategorizedProducts = Data.TotalProducts()
        };
    }

    public record CategoryInput(string Name, string Status = "VISIBLE");

    public object CreateCategory(CategoryInput r) => SaveCategory(new(), r);

    public object EditCategory(long id, CategoryInput r) => SaveCategory(Get(Data.Find<Category>(id)), r);

    public object Hide(long id) => EditCategory(id, new(Get(Data.Find<Category>(id)).Name, "HIDDEN"));

    public object Show(long id) => EditCategory(id, new(Get(Data.Find<Category>(id)).Name, "VISIBLE"));
    object SaveCategory(Category c, CategoryInput r)
    {
        var name = r.Name.Trim();
        Check(name.Length is> 0 and <= 100 && r.Status is "VISIBLE" or "HIDDEN");
        Check(!Data.CategoryNameExists(c.Id, name), "Trùng tên", 409);
        if (c.Id == 0)
            Data.Add(c);
        c.Name = name;
        c.Status = r.Status;
        if (c.Status == "HIDDEN")
            foreach (var p in Data.ProductsInCategory(c.Id))
                p.Status = "INACTIVE";
        Data.SaveChanges();
        indexer.Schedule(c.Id, category: true);
        return CategoryRow(c);
    }

    public object DeleteCategory(long id)
    {
        Check(!Data.CategoryHasProducts(id), "Danh mục còn sản phẩm", 409);
        foreach (var c in Data.CouponsForCategory(id))
            c.ApplicableCategoryId = null;
        Data.Remove(Get(Data.Find<Category>(id)));
        Data.SaveChanges();
        return Done();
    }

    static string Level(int n) => n == 0 ? "OUT" : n < 5 ? "LOW" : "AVAILABLE";

    public object AdminProducts(string? keyword, long? categoryId, string? status, string? stock)
    {
        var rows = Data.ProductsWithStock();
        var search = Fold(keyword ?? "");
        var skuMatches = search.Length == 0 ? new HashSet<long>() : Data.ProductSkus()
            .Where(v => Fold(v.Sku ?? "").Contains(search)).Select(v => v.ProductId).ToHashSet();
        var filtered = rows.Where(x => (categoryId == null || categoryId == x.Product.CategoryId) && (status is null or "ALL" || x.Product.Status == status) && (stock is null or "ALL" || Level(x.Stock) == stock) && (Fold(x.Product.Name).Contains(search) || skuMatches.Contains(x.Product.Id)));
        return new
        {
            paged = Page(filtered.Select(x => Card(x.Product))),
            totalProducts = rows.Count,
            visibleCategories = Data.VisibleCategoryCount(),
            inventoryValue = rows.Sum(x => x.Stock * x.Product.Price),
            activeProducts = rows.Count(x => x.Product.Status == "ACTIVE"),
            inactiveProducts = rows.Count(x => x.Product.Status == "INACTIVE"),
            lowStockCount = rows.Count(x => x.Stock < 5),
            outOfStockCount = rows.Count(x => x.Stock == 0)
        };
    }

    public object Meta(string mode = "create") => new
    {
        categories = Data.FormCategories(mode).Select(CategoryRow),
        standardSizes = Sizes.Where(s => s != "XXL"),
        standardColors = Colors.Keys
    };

    public object EditDetail(long id) => Card(Get(Data.Find<Product>(id)), true);
    public record ProductInput(string Name, long CategoryId, string Gender, decimal Price, decimal? SalePrice, string Description, string? ImageUrl, string[] Sizes, string[] Colors, string[] SelectedVariants, int StockQuantity = 0);

    public object Create(ProductInput r) => SaveProduct(new(), r);

    public object Edit(long id, ProductInput r) => SaveProduct(Get(Data.Find<Product>(id)), r);

    public async Task<object> CreateUpload(ProductInput r, long length, string? contentType, Func<Stream>? openImage) => Create(await Upload(r, length, contentType, openImage));

    public async Task<object> EditUpload(long id, ProductInput r, long length, string? contentType, Func<Stream>? openImage) => Edit(id, await Upload(r, length, contentType, openImage));
    async Task<ProductInput> Upload(ProductInput r, long length, string? contentType, Func<Stream>? openImage)
    {
        if (openImage == null)
            return r;
        Check(length is> 0 and <= 10000000 && contentType is "image/png" or "image/webp" or "image/jpeg");
        using var stream = openImage();
        var url = await imageStore.Upload(stream);
        return r with { ImageUrl = url };
    }

    object SaveProduct(Product p, ProductInput r)
    {
        bool fresh = p.Id == 0;
        var category = Get(Data.Find<Category>(r.CategoryId));
        Check(!fresh || category.Status == "VISIBLE");
        var sale = r.SalePrice ?? r.Price;
        Check(r.Name.Trim().Length is> 0 and <= 200 && r.Price > 0 && r.Price % 1000 == 0 && sale >= 0 && sale <= r.Price && sale % 1000 == 0 && r.Gender is "MALE" or "FEMALE" or "UNISEX" && !string.IsNullOrWhiteSpace(r.Description) && r.SelectedVariants.Length > 0);
        p.ImageUrl = string.IsNullOrWhiteSpace(r.ImageUrl) ? p.ImageUrl : r.ImageUrl;
        Check(!string.IsNullOrWhiteSpace(p.ImageUrl), "Thiếu ảnh");
        using var tx = Data.BeginTransaction();
        p.Name = r.Name.Trim();
        p.Price = r.Price;
        p.SalePrice = sale;
        p.CategoryId = r.CategoryId;
        p.Description = r.Description;
        p.Gender = r.Gender;
        if (fresh)
        {
            p.CreatedAt = Now;
            p.Status = "ACTIVE";
            Data.Add(p);
        }

        if (category.Status == "HIDDEN")
            p.Status = "INACTIVE";
        Data.SaveChanges();
        var old = Data.AllProductVariants(p.Id);
        foreach (var v in old)
            v.Status = "INACTIVE";
        var seq = old.Select(v => int.TryParse(v.Sku?.Split('-').Last(), out var n) ? n : 0).DefaultIfEmpty().Max();
        foreach (var pair in r.SelectedVariants.Distinct())
        {
            var parts = pair.Split("___");
            Check(parts.Length == 2 && r.Sizes.Contains(parts[0]) && r.Colors.Contains(parts[1]) && parts.All(s => !string.IsNullOrWhiteSpace(s)));
            var v = old.SingleOrDefault(x => x.Size.Equals(parts[0], StringComparison.OrdinalIgnoreCase) && x.Color.Equals(parts[1], StringComparison.OrdinalIgnoreCase));
            if (v == null)
            {
                v = new()
                {
                    ProductId = p.Id,
                    Size = parts[0],
                    Color = parts[1],
                    Sku = $"PRD-{p.Id:D5}-{++seq:D3}",
                    StockQuantity = fresh ? Math.Max(0, r.StockQuantity) : 0
                };
                Data.Add(v);
            }

            v.Status = "ACTIVE";
        }

        Data.SaveChanges();
        tx.Commit();
        indexer.Schedule(p.Id);
        return new
        {
            p.Id,
            p.Name,
            p.ImageUrl,
            variantCount = r.SelectedVariants.Distinct().Count(),
            message = "Đã lưu sản phẩm"
        };
    }

    public object ToggleProduct(long id)
    {
        var p = Get(Data.Find<Product>(id));
        Check(Get(Data.Find<Category>(p.CategoryId)).Status == "VISIBLE");
        p.Status = p.Status == "ACTIVE" ? "INACTIVE" : "ACTIVE";
        Data.SaveChanges();
        indexer.Schedule(p.Id);
        return Card(p);
    }

    public object DeleteProduct(long id)
    {
        using var tx = Data.BeginTransaction();
        var ids = Data.ProductVariantIds(id);
        Check(!Data.VariantsHaveOrders(ids), "Sản phẩm đã có trong đơn", 409);
        Data.DeleteProductDependents(id, ids);
        Data.Remove(Get(Data.Find<Product>(id)));
        Data.SaveChanges();
        tx.Commit();
        indexer.Schedule(id);
        return Done();
    }
}
