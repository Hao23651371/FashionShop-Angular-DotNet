using Microsoft.AspNetCore.Authorization;
using static FashionShop.Application.CatalogService;

public sealed partial class CatalogController
{
    [Authorize(Roles = Staff), HttpPost("admin/embeddings/rebuild")]
    public Task<object> Rebuild(bool force = true) => service.Rebuild(force);

    [HttpGet("chatbot/products/{id}")]
    public object Summary(long id) => service.Summary(id);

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
