using FashionShop.Domain;
using static FashionShop.Application.Formatting;

namespace FashionShop.Application;

public sealed partial class CatalogService
{

    public Task<object> Rebuild(bool force = true) =>
        embeddingIndex.Rebuild(force, Actor.Cancellation);

    Task<List<Product>> Semantic(string q, int limit) =>
        chatCatalog.Semantic(q, limit, Actor.Cancellation); //Gọi dịch vụ tìm kiếm theo vector.

    Task<string?> Gemini(string prompt, bool chat = false) =>
        ai.Gemini(prompt, chat, Actor.Cancellation);

    public object Summary(long id) //API lấy thông tin thẻ sản phẩm trong Chatbot
    {
        var p = Get(Data.VisibleProduct(id));
        return new
        {
            p.Id,
            p.Name,
            categoryName = Names[p.CategoryId],
            p.ImageUrl,
            onSale = p.Current() < p.Price,
            discountPercent = p.Percent(),
            totalStock = Data.ActiveProductStock(id),
            currentPrice = p.Current(),
            currentPriceFormatted = Money(p.Current()),
            priceFormatted = Money(p.Price)
        };
    }

}
