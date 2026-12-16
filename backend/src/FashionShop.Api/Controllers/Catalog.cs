using Microsoft.AspNetCore.Authorization;
using System.Globalization;

public sealed partial class CatalogController(Shop db) : ShopController(db)
{
    static readonly string[] Sizes = ["XS", "S", "M", "L", "XL", "2XL", "3XL", "XXL", "FREESIZE"];
    static readonly Dictionary<string, string> Colors = new()
    {
        ["Đen"] = "#000000",
        ["Trắng"] = "#ffffff",
        ["Be"] = "#dfc8ae",
        ["Xám"] = "#808080",
        ["Xanh navy"] = "#182740",
        ["Xanh nhạt"] = "#add8e6",
        ["Kem"] = "#fffdd0",
        ["Camel"] = "#c19a6b",
        ["Xanh denim"] = "#426b93",
        ["Nâu"] = "#794d36"
    };
    static string Fold(string s) => string.Concat(s.ToLowerInvariant().Replace('đ', 'd').Normalize(NormalizationForm.FormD).Where(ch => CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark));
    [HttpGet("categories")]
    public object Categories() => Db.Categories.Where(c => c.Status == "VISIBLE").OrderBy(c => c.Name).Select(c => new { c.Id, c.Name }).ToList();
    Dictionary<long, string>? categories;
    Dictionary<long, string> Names => categories ??= Db.Categories.ToDictionary(c => c.Id, c => c.Name);

    object Card(Product p, bool admin = false)
    {
        var variants = Db.ProductVariants.Where(v => v.ProductId == p.Id && (admin || v.Status == "ACTIVE")).OrderBy(v => v.Id).ToList();
        var totalStock = variants.Sum(v => v.StockQuantity);
        var images = Db.ProductImages.Where(i => i.ProductId == p.Id).OrderBy(i => i.DisplayOrder).Select(i => i.ImageUrl).ToList();
        if (p.ImageUrl != null && !images.Contains(p.ImageUrl))
            images.Insert(0, p.ImageUrl);
        return new
        {
            p.Id,
            p.Name,
            p.CategoryId,
            categoryName = Names[p.CategoryId],
            p.ImageUrl,
            imageUrls = images,
            p.Description,
            p.Price,
            salePrice = p.Current() < p.Price ? p.SalePrice : null,
            onSale = p.Current() < p.Price,
            discountPercent = p.Percent(),
            currentPrice = p.Current(),
            p.Gender,
            genderLabel = p.Gender switch
            {
                "MALE" => "Nam",
                "FEMALE" => "Nữ",
                _ => "Unisex"
            },
            p.Status,
            createdAt = p.CreatedAt.Local(),
            totalStock,
            soldOut = totalStock == 0,
            variantCount = variants.Count,
            variants = variants.Select(v => new { v.Id, v.Size, v.Color, v.Sku, v.StockQuantity, inStock = v.StockQuantity > 0, v.Status }),
            colors = variants.Select(v => v.Color).Distinct().Select(name => new { name, hex = Colors.GetValueOrDefault(name, "#aaaaaa") }),
            sizes = variants.Select(v => v.Size).Distinct().OrderBy(s => Array.IndexOf(Sizes, s))
        };
    }

    IEnumerable<Product> Filter(string? gender, string? sort, string? keyword = null, long? categoryId = null, string? priceRange = null, bool sale = false)
    {
        var q = Visible;
        if (categoryId > 0)
            q = q.Where(p => p.CategoryId == categoryId);
        if (gender is "MALE" or "FEMALE" or "UNISEX")
            q = q.Where(p => p.Gender == gender || p.Gender == "UNISEX");
        if (sale)
            q = q.Where(p => p.SalePrice > 0 && p.SalePrice < p.Price);
        var rows = q.AsEnumerable().Where(p => (string.IsNullOrWhiteSpace(keyword) || Fold(p.Name).Contains(Fold(keyword))) && (priceRange switch
        {
            "under500" => p.Current() < 500000,
            "500to1m" => p.Current()is >= 500000 and <= 1000000,
            "1mto2m" => p.Current()is> 1000000 and <= 2000000,
            "above2m" => p.Current() > 2000000,
            _ => true
        }));
        return sort switch
        {
            "price-asc" => rows.OrderBy(p => p.Current()),
            "price-desc" => rows.OrderByDescending(p => p.Current()),
            "name-asc" => rows.OrderBy(p => p.Name),
            "discount-desc" => rows.OrderByDescending(p => p.Percent()),
            _ => rows.OrderByDescending(p => p.CreatedAt).ThenByDescending(p => p.Id)};
    }

    [HttpGet("products")]
    public object Products(string? gender, string? sort, string? keyword, long? categoryId, string? priceRange, bool onSaleOnly = false) => Cards(Filter(gender, sort, keyword, categoryId, priceRange, onSaleOnly), 12);
    object Cards(IEnumerable<Product> rows, int size)
    {
        var list = rows.ToList();
        var page = int.TryParse(Request.Query["page"], out var p) ? Math.Max(1, p) : 1;
        var pageSize = int.TryParse(Request.Query["pageSize"], out var n) ? Math.Clamp(n, 1, 50) : size;
        return new
        {
            page,
            pageSize,
            totalItems = list.Count,
            totalPages = (list.Count + pageSize - 1) / pageSize,
            items = list.Skip((int)Math.Min(int.MaxValue, (page - 1L) * pageSize)).Take(pageSize).Select(x => Card(x)).ToList()
        };
    }

    [HttpGet("products/latest")]
    public object Latest() => Cards(Filter(null, null), 10);
    [HttpGet("products/{id:long}")]
    public object Detail(long id)
    {
        var p = Get(Visible.SingleOrDefault(x => x.Id == id));
        return new
        {
            product = Card(p),
            relatedProducts = Visible.Where(x => x.CategoryId == p.CategoryId && x.Id != id).Take(4).ToList().Select(x => Card(x)),
            isWishlisted = Db.WishlistItems.Any(x => x.UserProfileId == Uid && x.ProductId == id)
        };
    }

    [HttpGet("sale")]
    public object Sale(string? gender, string sort = "discount-desc")
    {
        var rows = Filter(gender, sort, sale: true).Take(100).ToList();
        var now = Now;
        return new
        {
            products = rows.Select(x => Card(x)),
            totalCount = rows.Count,
            maxDiscount = Filter(null, null, sale: true).Select(p => p.Percent()).DefaultIfEmpty().Max(),
            coupons = Db.Coupons.Where(c => c.Status == "ACTIVE" && c.StartDate <= now && c.EndDate >= now && c.UsedCount < c.Quantity).ToList()
        };
    }

    [HttpGet("products/search")]
    public async Task<object> Search(string? q, int limit = 6)
    {
        Check(Request.Query.ContainsKey("q"));
        if (string.IsNullOrWhiteSpace(q))
            return Array.Empty<object>();
        var rows = Visible.ToList().Where(x => Fold(x.Name + " " + Names[x.CategoryId]).Contains(Fold(q.Trim()))).OrderByDescending(x => x.Name.Contains(q, StringComparison.OrdinalIgnoreCase)).Take(Math.Clamp(limit, 1, 20)).ToList();
        if (rows.Count == 0 && q.Length >= 2)
            rows = await Semantic(q, Math.Clamp(limit, 1, 3));
        return rows.Select(p => Card(p)).ToList();
    }

    IQueryable<WishlistItem> Mine => Db.WishlistItems.Where(i => i.UserProfileId == Uid);

    IQueryable<Product> Liked =>
        from i in Mine
        join p in Visible on i.ProductId equals p.Id
        orderby i.AddedAt descending
        select p;

    [Authorize, HttpGet("wishlist")]
    public object Wishlist()
    {
        var items = Liked.ToList().Select(p => Card(p)).ToList();
        return new
        {
            items,
            count = items.Count
        };
    }

    [Authorize, HttpPost("wishlist/toggle/{productId}")]
    public object Toggle(long productId)
    {
        var old = Mine.SingleOrDefault(i => i.ProductId == productId);
        if (old == null)
        {
            Get(Visible.SingleOrDefault(p => p.Id == productId));
            Db.Add(new WishlistItem { UserProfileId = Uid, ProductId = productId, AddedAt = Now });
        }
        else
            Db.Remove(old);
        Db.SaveChanges();
        return new
        {
            liked = old == null,
            count = Liked.Count()
        };
    }

    [Authorize, HttpDelete("wishlist/{productId}")]
    public object RemoveWish(long productId)
    {
        Mine.Where(i => i.ProductId == productId).ExecuteDelete();
        return new
        {
            count = Liked.Count()
        };
    }

    [Authorize, HttpDelete("wishlist")]
    public object ClearWish()
    {
        Mine.ExecuteDelete();
        return new
        {
            count = 0
        };
    }
}
