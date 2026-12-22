using Microsoft.AspNetCore.Authorization;
using static FashionShop.Application.CatalogService;

public sealed partial class CatalogController(CatalogService service) : ShopController
{
    [HttpGet("categories")]
    public object Categories() => service.Categories();

    [HttpGet("products")]
    public object Products(string? gender, string? sort, string? keyword, long? categoryId, string? priceRange, bool onSaleOnly = false) => service.Products(gender, sort, keyword, categoryId, priceRange, onSaleOnly);

    [HttpGet("products/latest")]
    public object Latest() => service.Latest();

    [HttpGet("products/{id:long}")]
    public object Detail(long id) => service.Detail(id);

    [HttpGet("sale")]
    public object Sale(string? gender, string sort = "discount-desc") => service.Sale(gender, sort);

    [HttpGet("products/search")]
    public Task<object> Search(string? q, int limit = 6)
    {
        if (!Request.Query.ContainsKey("q")) throw new Fault(400, "Dữ liệu chưa hợp lệ");
        return service.Search(q, limit);
    }

    [Authorize, HttpGet("wishlist")]
    public object Wishlist() => service.Wishlist();

    [Authorize, HttpPost("wishlist/toggle/{productId}")]
    public object Toggle(long productId) => service.Toggle(productId);

    [Authorize, HttpDelete("wishlist/{productId}")]
    public object RemoveWish(long productId) => service.RemoveWish(productId);

    [Authorize, HttpDelete("wishlist")]
    public object ClearWish() => service.ClearWish();
}
