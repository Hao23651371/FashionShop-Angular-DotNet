using FashionShop.Domain;
using static FashionShop.Application.Formatting;

namespace FashionShop.Application;

public sealed partial class CatalogService(IShopRepository data, ShopActor actor, IChatCatalog chatCatalog, IEmbeddingIndex embeddingIndex, IReportAdvice ai, IProductIndexer indexer, IImageStore imageStore, IReportGenerator reportGenerator) : ShopService(data, actor)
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
    public object Categories() => Data.VisibleCategories();
    Dictionary<long, string>? categories;
    Dictionary<long, string> Names => categories ??= Data.CategoryNames();

    object Card(Product p, bool admin = false)
    {
        var variants = Data.ProductVariants(p.Id, admin);
        var totalStock = variants.Sum(v => v.StockQuantity);
        var images = Data.ProductImages(p.Id);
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
        var q = Data.VisibleProducts(categoryId, gender, sale);
        var rows = q.Where(p => (string.IsNullOrWhiteSpace(keyword) || Fold(p.Name).Contains(Fold(keyword))) && (priceRange switch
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

    public object Products(string? gender, string? sort, string? keyword, long? categoryId, string? priceRange, bool onSaleOnly = false) => Cards(Filter(gender, sort, keyword, categoryId, priceRange, onSaleOnly), 12);
    object Cards(IEnumerable<Product> rows, int size)
    {
        var list = rows.ToList();
        var page = Actor.Page;
        var pageSize = Actor.PageSize ?? size;
        return new
        {
            page,
            pageSize,
            totalItems = list.Count,
            totalPages = (list.Count + pageSize - 1) / pageSize,
            items = list.Skip((int)Math.Min(int.MaxValue, (page - 1L) * pageSize)).Take(pageSize).Select(x => Card(x)).ToList()
        };
    }

    public object Latest() => Cards(Filter(null, null), 10);
    public object Detail(long id)
    {
        var p = Get(Data.VisibleProduct(id));
        return new
        {
            product = Card(p),
            relatedProducts = Data.RelatedProducts(p.CategoryId, id).Select(x => Card(x)),
            isWishlisted = Data.IsWishlisted(Uid, id)
        };
    }

    public object Sale(string? gender, string sort = "discount-desc")
    {
        var rows = Filter(gender, sort, sale: true).Take(100).ToList();
        var now = Now;
        return new
        {
            products = rows.Select(x => Card(x)),
            totalCount = rows.Count,
            maxDiscount = Filter(null, null, sale: true).Select(p => p.Percent()).DefaultIfEmpty().Max(),
            coupons = Data.AvailableSaleCoupons(now)
        };
    }

    public async Task<object> Search(string? q, int limit = 6)
    {
        if (string.IsNullOrWhiteSpace(q))
            return Array.Empty<object>();
        var rows = Data.VisibleProducts().Where(x => Fold(x.Name + " " + Names[x.CategoryId]).Contains(Fold(q.Trim()))).OrderByDescending(x => x.Name.Contains(q, StringComparison.OrdinalIgnoreCase)).Take(Math.Clamp(limit, 1, 20)).ToList();
        if (rows.Count == 0 && q.Length >= 2)
            rows = await Semantic(q, Math.Clamp(limit, 1, 3));
        return rows.Select(p => Card(p)).ToList();
    }

    public object Wishlist()
    {
        var items = Data.LikedProducts(Uid).Select(p => Card(p)).ToList();
        return new
        {
            items,
            count = items.Count
        };
    }

    public object Toggle(long productId)
    {
        var old = Data.WishlistItem(Uid, productId);
        if (old == null)
        {
            Get(Data.VisibleProduct(productId));
            Data.Add(new WishlistItem { UserProfileId = Uid, ProductId = productId, AddedAt = Now });
        }
        else
            Data.Remove(old);
        Data.SaveChanges();
        return new
        {
            liked = old == null,
            count = Data.LikedCount(Uid)
        };
    }

    public object RemoveWish(long productId)
    {
        Data.DeleteWishlist(Uid, productId);
        return new
        {
            count = Data.LikedCount(Uid)
        };
    }

    public object ClearWish()
    {
        Data.DeleteWishlist(Uid);
        return new
        {
            count = 0
        };
    }
}
