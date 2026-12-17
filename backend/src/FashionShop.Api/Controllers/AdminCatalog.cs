using Microsoft.AspNetCore.Authorization;
using System.Text.Json;

public sealed partial class CatalogController
{
    const string Staff = "ADMIN,STAFF";
    object CategoryRow(Category c) => new
    {
        c.Id,
        c.Name,
        c.Status,
        productCount = Db.Products.Count(p => p.CategoryId == c.Id)
    };
    [Authorize(Roles = Staff), HttpGet("admin/categories")]
    public object AdminCategories(string? keyword, string? status)
    {
        var all = Db.Categories.OrderByDescending(x => x.Id).ToList();
        return new
        {
            paged = Page(all.Where(c => (status is null or "ALL" || c.Status == status) && Fold(c.Name).Contains(Fold(keyword ?? ""))).Select(CategoryRow)),
            categoryCount = all.Count,
            visibleCategoryCount = all.Count(c => c.Status == "VISIBLE"),
            hiddenCategoryCount = all.Count(c => c.Status == "HIDDEN"),
            totalCategorizedProducts = Db.Products.Count()
        };
    }

    public record CategoryInput(string Name, string Status = "VISIBLE");
    [Authorize(Roles = Staff), HttpPost("admin/categories")]
    public object CreateCategory(CategoryInput r) => StatusCode(201, SaveCategory(new(), r));
    [Authorize(Roles = Staff), HttpPut("admin/categories/{id}")]
    public object EditCategory(long id, CategoryInput r) => SaveCategory(Get(Db.Categories.Find(id)), r);
    [Authorize(Roles = Staff), HttpPatch("admin/categories/{id}/hide")]
    public object Hide(long id) => EditCategory(id, new(Get(Db.Categories.Find(id)).Name, "HIDDEN"));
    [Authorize(Roles = Staff), HttpPatch("admin/categories/{id}/show")]
    public object Show(long id) => EditCategory(id, new(Get(Db.Categories.Find(id)).Name, "VISIBLE"));
    object SaveCategory(Category c, CategoryInput r)
    {
        var name = r.Name.Trim();
        Check(name.Length is> 0 and <= 100 && r.Status is "VISIBLE" or "HIDDEN");
        Check(!Db.Categories.Any(x => x.Id != c.Id && x.Name.ToLower() == name.ToLower()), "Trùng tên", 409);
        if (c.Id == 0)
            Db.Add(c);
        c.Name = name;
        c.Status = r.Status;
        if (c.Status == "HIDDEN")
            foreach (var p in Db.Products.Where(x => x.CategoryId == c.Id))
                p.Status = "INACTIVE";
        Db.SaveChanges();
        HttpContext.RequestServices.GetRequiredService<ProductIndexWorker>().Schedule(c.Id, category: true);
        return CategoryRow(c);
    }

    [Authorize(Roles = Staff), HttpDelete("admin/categories/{id}")]
    public object DeleteCategory(long id)
    {
        Check(!Db.Products.Any(p => p.CategoryId == id), "Danh mục còn sản phẩm", 409);
        foreach (var c in Db.Coupons.Where(x => x.ApplicableCategoryId == id))
            c.ApplicableCategoryId = null;
        Db.Remove(Get(Db.Categories.Find(id)));
        Db.SaveChanges();
        return Done();
    }

    static string Level(int n) => n == 0 ? "OUT" : n < 5 ? "LOW" : "AVAILABLE";
    [Authorize(Roles = Staff), HttpGet("admin/products")]
    public object AdminProducts(string? keyword, long? categoryId, string? status, string? stock)
    {
        var rows = Db.Products.OrderByDescending(p => p.Id).Select(p => new { p, n = Db.ProductVariants.Where(v => v.ProductId == p.Id && v.Status == "ACTIVE").Sum(v => v.StockQuantity) }).ToList();
        var search = Fold(keyword ?? "");
        var skuMatches = search.Length == 0 ? new HashSet<long>() : Db.ProductVariants
            .Select(v => new { v.ProductId, v.Sku }).AsEnumerable()
            .Where(v => Fold(v.Sku ?? "").Contains(search)).Select(v => v.ProductId).ToHashSet();
        var filtered = rows.Where(x => (categoryId == null || categoryId == x.p.CategoryId) && (status is null or "ALL" || x.p.Status == status) && (stock is null or "ALL" || Level(x.n) == stock) && (Fold(x.p.Name).Contains(search) || skuMatches.Contains(x.p.Id)));
        return new
        {
            paged = Page(filtered.Select(x => Card(x.p))),
            totalProducts = rows.Count,
            visibleCategories = Db.Categories.Count(c => c.Status == "VISIBLE"),
            inventoryValue = rows.Sum(x => x.n * x.p.Price),
            activeProducts = rows.Count(x => x.p.Status == "ACTIVE"),
            inactiveProducts = rows.Count(x => x.p.Status == "INACTIVE"),
            lowStockCount = rows.Count(x => x.n < 5),
            outOfStockCount = rows.Count(x => x.n == 0)
        };
    }

    [Authorize(Roles = Staff), HttpGet("admin/products/form-meta")]
    public object Meta(string mode = "create") => new
    {
        categories = Db.Categories.Where(c => mode == "edit" || c.Status == "VISIBLE").ToList().Select(CategoryRow),
        standardSizes = Sizes.Where(s => s != "XXL"),
        standardColors = Colors.Keys
    };
    [Authorize(Roles = Staff), HttpGet("admin/products/{id}")]
    public object EditDetail(long id) => Card(Get(Db.Products.Find(id)), true);
    public record ProductInput(string Name, long CategoryId, string Gender, decimal Price, decimal? SalePrice, string Description, string? ImageUrl, string[] Sizes, string[] Colors, string[] SelectedVariants, int StockQuantity = 0);
    [Authorize(Roles = Staff), HttpPost("admin/products"), Consumes("application/json")]
    public object Create(ProductInput r) => StatusCode(201, SaveProduct(new(), r));
    [Authorize(Roles = Staff), HttpPut("admin/products/{id}"), Consumes("application/json")]
    public object Edit(long id, ProductInput r) => SaveProduct(Get(Db.Products.Find(id)), r);
    [Authorize(Roles = Staff), HttpPost("admin/products"), Consumes("multipart/form-data")]
    public async Task<object> CreateUpload([FromForm] ProductInput r, IFormFile? image) => Create(await Upload(r, image));
    [Authorize(Roles = Staff), HttpPut("admin/products/{id}"), Consumes("multipart/form-data")]
    public async Task<object> EditUpload(long id, [FromForm] ProductInput r, IFormFile? image) => Edit(id, await Upload(r, image));
    async Task<ProductInput> Upload(ProductInput r, IFormFile? image)
    {
        if (image == null)
            return r;
        Check(image.Length is> 0 and <= 10000000 && image.ContentType is "image/png" or "image/webp" or "image/jpeg");
        var cfg = HttpContext.RequestServices.GetRequiredService<IConfiguration>().GetSection("Cloudinary");
        Check(cfg["Secret"] != null && cfg["Key"] != null && cfg["Cloud"] != null, "Thiếu cấu hình Cloudinary", 503);
        var timestamp = DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString();
        var signature = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes("timestamp=" + timestamp + cfg["Secret"])));
        using var form = new MultipartFormDataContent();
        form.Add(new StringContent(timestamp), "timestamp");
        form.Add(new StringContent(signature), "signature");
        form.Add(new StringContent(cfg["Key"]!), "api_key");
        form.Add(new StreamContent(image.OpenReadStream()), "file", "image");
        using var client = HttpContext.RequestServices.GetRequiredService<IHttpClientFactory>().CreateClient();
        using var response = await client.PostAsync("https://api.cloudinary.com/v1_1/" + cfg["Cloud"] + "/image/upload", form);
        response.EnsureSuccessStatusCode();
        var data = await response.Content.ReadFromJsonAsync<JsonElement>();
        return r with
        {
            ImageUrl = data.GetProperty("secure_url").GetString()
        };
    }

    object SaveProduct(Product p, ProductInput r)
    {
        bool fresh = p.Id == 0;
        var category = Get(Db.Categories.Find(r.CategoryId));
        Check(!fresh || category.Status == "VISIBLE");
        var sale = r.SalePrice ?? r.Price;
        Check(r.Name.Trim().Length is> 0 and <= 200 && r.Price > 0 && r.Price % 1000 == 0 && sale >= 0 && sale <= r.Price && sale % 1000 == 0 && r.Gender is "MALE" or "FEMALE" or "UNISEX" && !string.IsNullOrWhiteSpace(r.Description) && r.SelectedVariants.Length > 0);
        p.ImageUrl = string.IsNullOrWhiteSpace(r.ImageUrl) ? p.ImageUrl : r.ImageUrl;
        Check(!string.IsNullOrWhiteSpace(p.ImageUrl), "Thiếu ảnh");
        using var tx = Db.Database.BeginTransaction();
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
            Db.Add(p);
        }

        if (category.Status == "HIDDEN")
            p.Status = "INACTIVE";
        Db.SaveChanges();
        var old = Db.ProductVariants.Where(v => v.ProductId == p.Id).ToList();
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
                Db.Add(v);
            }

            v.Status = "ACTIVE";
        }

        Db.SaveChanges();
        tx.Commit();
        HttpContext.RequestServices.GetRequiredService<ProductIndexWorker>().Schedule(p.Id);
        return new
        {
            p.Id,
            p.Name,
            p.ImageUrl,
            variantCount = r.SelectedVariants.Distinct().Count(),
            message = "Đã lưu sản phẩm"
        };
    }

    [Authorize(Roles = Staff), HttpPatch("admin/products/{id}/toggle-status")]
    public object ToggleProduct(long id)
    {
        var p = Get(Db.Products.Find(id));
        Check(Get(Db.Categories.Find(p.CategoryId)).Status == "VISIBLE");
        p.Status = p.Status == "ACTIVE" ? "INACTIVE" : "ACTIVE";
        Db.SaveChanges();
        HttpContext.RequestServices.GetRequiredService<ProductIndexWorker>().Schedule(p.Id);
        return Card(p);
    }

    [Authorize(Roles = Staff), HttpDelete("admin/products/{id}")]
    public object DeleteProduct(long id)
    {
        using var tx = Db.Database.BeginTransaction();
        var ids = Db.ProductVariants.Where(v => v.ProductId == id).Select(v => v.Id).ToArray();
        Check(!Db.OrderItems.Any(i => ids.Contains(i.VariantId)), "Sản phẩm đã có trong đơn", 409);
        Db.WishlistItems.Where(x => x.ProductId == id).ExecuteDelete();
        Db.CartItems.Where(x => ids.Contains(x.VariantId)).ExecuteDelete();
        Db.History.Where(x => ids.Contains(x.VariantId)).ExecuteDelete();
        Db.ProductImages.Where(x => x.ProductId == id).ExecuteDelete();
        Db.ProductVariants.Where(x => x.ProductId == id).ExecuteDelete();
        Db.Remove(Get(Db.Products.Find(id)));
        Db.SaveChanges();
        tx.Commit();
        HttpContext.RequestServices.GetRequiredService<ProductIndexWorker>().Schedule(id);
        return Done();
    }
}
