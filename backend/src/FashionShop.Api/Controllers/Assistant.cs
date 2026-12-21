using Microsoft.AspNetCore.Authorization;

public sealed partial class CatalogController 
{
    [Authorize(Roles = Staff), HttpPost("admin/embeddings/rebuild")]
    public Task<object> Rebuild(bool force = true) =>
        HttpContext.RequestServices.GetRequiredService<ChatCatalog>().Rebuild(force, HttpContext.RequestAborted);

    Task<List<Product>> Semantic(string q, int limit) =>
        HttpContext.RequestServices.GetRequiredService<IChatCatalog>().Semantic(q, limit, HttpContext.RequestAborted); //Gọi dịch vụ tìm kiếm theo vector.

    Task<string?> Gemini(string prompt, bool chat = false) =>
        HttpContext.RequestServices.GetRequiredService<AiGenerationClient>().Gemini(prompt, chat, HttpContext.RequestAborted);

    [HttpGet("chatbot/products/{id}")]
    public object Summary(long id) //API lấy thông tin thẻ sản phẩm trong Chatbot
    {
        var p = Get(Visible.SingleOrDefault(p => p.Id == id));
        return new
        {
            p.Id,
            p.Name,
            categoryName = Names[p.CategoryId],
            p.ImageUrl,
            onSale = p.Current() < p.Price,
            discountPercent = p.Percent(),
            totalStock = Db.ProductVariants.Where(v => v.ProductId == id && v.Status == "ACTIVE").Sum(v => v.StockQuantity),
            currentPrice = p.Current(),
            currentPriceFormatted = Money(p.Current()),
            priceFormatted = Money(p.Price)
        };
    }

    [HttpPost("chatbot/stream")]
    public async Task Stream(Chat r) // Stream chatbot response
    {
        var chatbot = HttpContext.RequestServices.GetRequiredService<ChatbotService>();
        Response.ContentType = "text/plain; charset=utf-8";
        Response.Headers.CacheControl = "no-cache";
        await chatbot.Stream(r, async chunk => //nhận từng chunk dữ liệu từ chatbot
        {
            if (!Response.HasStarted)
            {
                if (chunk.ProductIds != null) Response.Headers["X-Product-Ids"] = chunk.ProductIds;
                if (chunk.Provider != null) Response.Headers["X-Chat-Provider"] = chunk.Provider;
            }
            await Response.WriteAsync(chunk.Text, HttpContext.RequestAborted);
            await Response.Body.FlushAsync(HttpContext.RequestAborted);
        }, HttpContext.RequestAborted);
    }
}
