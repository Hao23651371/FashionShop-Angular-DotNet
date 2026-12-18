using Microsoft.AspNetCore.Authorization;
using System.Text.Json;

public sealed partial class CatalogController
{
    HttpClient Client() => HttpContext.RequestServices.GetRequiredService<IHttpClientFactory>().CreateClient();
    string Ollama => Config["Ollama:Url"]?.TrimEnd('/') ?? "http://localhost:11434";

    async Task<string> Embed(string input)
    {
        return await ProductIndexWorker.Embed(HttpContext.RequestServices.GetRequiredService<IHttpClientFactory>(),
            Config, input, HttpContext.RequestAborted);
    }

    [Authorize(Roles = Staff), HttpPost("admin/embeddings/rebuild")]
    public async Task<object> Rebuild(bool force = true)
    {
        await Db.Database.ExecuteSqlRawAsync("CREATE EXTENSION IF NOT EXISTS vector");
        await Db.Database.ExecuteSqlRawAsync("CREATE TABLE IF NOT EXISTS product_embedding(product_id bigint PRIMARY KEY REFERENCES product(id) ON DELETE CASCADE, embedding vector(1024) NOT NULL)");
        var indexedCount = 0;
        foreach (var p in Visible.ToList())
        {
            if (!force && Db.Database.SqlQuery<long>($"SELECT product_id AS \"Value\" FROM product_embedding WHERE product_id={p.Id}").Any())
                continue;
            var vector = await Embed(p.Name + " " + Names[p.CategoryId] + " " + p.Gender + " " + p.Description);
            await Db.Database.ExecuteSqlInterpolatedAsync($"INSERT INTO product_embedding VALUES ({p.Id},CAST({vector} AS vector)) ON CONFLICT(product_id) DO UPDATE SET embedding=excluded.embedding");
            indexedCount++;
        }

        return new
        {
            indexedCount,
            message = "Đã cập nhật chỉ mục"
        };
    }

    async Task<List<Product>> Semantic(string q, int limit)
    {
        try
        {
            var vector = await Embed(q);
            List<long> ids = await Db.Database.SqlQuery<long>($"""
                SELECT e.product_id AS "Value" FROM product_embedding e JOIN product p ON p.id=e.product_id JOIN category c ON c.id=p.category_id
                WHERE p.status='ACTIVE' AND c.status='VISIBLE' AND (embedding <=> CAST({vector} AS vector)) <= 0.6
                ORDER BY embedding <=> CAST({vector} AS vector) LIMIT {limit}
                """).ToListAsync();
            return Visible.Where(p => ids.Contains(p.Id)).ToList().OrderBy(p => ids.IndexOf(p.Id)).ToList();
        }
        catch (Exception ex)when (ex is HttpRequestException or TaskCanceledException or Npgsql.PostgresException or JsonException or Fault)
        {
            return[];
        }
    }

    async Task<string?> Gemini(string prompt, bool chat = false)
    {
        // Khóa riêng của chatbot không được dùng để gửi báo cáo doanh thu.
        var key = Config["Gemini:Key"] ?? (chat ? Config["Chatbot:GeminiKey"] : null);
        if (string.IsNullOrWhiteSpace(key))
            return null;
        using var client = Client();
        client.Timeout = TimeSpan.FromSeconds(chat ? 9 : 25);
        client.DefaultRequestHeaders.Add("x-goog-api-key", key);
        var model = Config["Gemini:Model"] ?? (chat ? Config["Chatbot:GeminiModel"] : null) ?? "gemini-2.5-flash";
        using var response = await client.PostAsJsonAsync("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", new { contents = new[] { new { parts = new[] { new { text = prompt } } } } }, HttpContext.RequestAborted);
        response.EnsureSuccessStatusCode();
        var data = await response.Content.ReadFromJsonAsync<JsonElement>();
        if (!data.TryGetProperty("candidates", out var candidates) || candidates.GetArrayLength() == 0)
            return null;
        return candidates[0].GetProperty("content").GetProperty("parts")[0].GetProperty("text").GetString();
    }

    [HttpGet("chatbot/products/{id}")]
    public object Summary(long id)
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

    public record Turn(string Role, string Content);
    public record Chat(string? Message, long? ProductId, Turn[]? History);
    static string Clip(string s, int length) => s[..Math.Min(length, s.Length)];
    static string? SizeAdvice(string q)
    {
        var kg = Regex.Match(q, @"(\d{2,3})\s*kg");
        var cm = Regex.Match(q, @"(\d{3})\s*cm|1m(\d{2})");
        if (!kg.Success || !cm.Success)
            return null;
        var male = Regex.IsMatch(q, @"\bnam\b");
        int weight = int.Parse(kg.Groups[1].Value), height = cm.Groups[1].Success ? int.Parse(cm.Groups[1].Value) : 100 + int.Parse(cm.Groups[2].Value);
        int w = (male ? new[]
        {
            57,
            66,
            75,
            84
        }

        : new[]
        {
            46,
            54,
            62,
            71
        }

        ).Count(x => weight >= x);
        int h = (male ? new[]
        {
            165,
            172,
            178,
            184
        }

        : new[]
        {
            156,
            164,
            170,
            176
        }

        ).Count(x => height >= x);
        var index = Regex.IsMatch(q, @"\b(om|slim)\b") ? Math.Min(w, h) : Math.Max(w, h) + (Regex.IsMatch(q, @"\b(rong|relaxed)\b") ? 1 : 0);
        return "Mình gợi ý size " + new[]
        {
            "S",
            "M",
            "L",
            "XL",
            "XXL"
        }[Math.Min(4, index)] + " theo chiều cao và cân nặng của bạn.";
    }

    async Task<string> Answer(Chat r)
    {
        var input = Clip(r.Message?.Trim() ?? "", 500);
        if (input == "")
            return "Bạn muốn hỏi gì về sản phẩm nào ạ?";
        var q = Fold(input);
        var turns = (r.History ?? []).TakeLast(6).Where(t => t.Role is "user" or "assistant").Select(t => t.Role + ": " + Clip(t.Content ?? "", 350));
        if (SizeAdvice(q)is string size)
            return size;
        if (q is "chao" or "xin chao" or "hi" or "hello")
            return "Chào bạn! Bạn muốn tìm sản phẩm hay cần tư vấn size?";
        if (q.Contains("coupon") || q.Contains("ma giam") || q.Contains("voucher"))
        {
            var now = Now;
            var codes = Db.Coupons.Where(c => c.Status == "ACTIVE" && c.StartDate <= now && c.EndDate >= now && c.UsedCount < c.Quantity).Take(5).Select(c => c.Code).ToList();
            return codes.Count == 0 ? "Hiện chưa có mã giảm giá." : "Mã đang áp dụng tùy điều kiện đơn hàng: " + string.Join(", ", codes);
        }

        if (q.Contains("doi tra") || q.Contains("doi size"))
            return "Hàng may sẵn còn nguyên tem mác, chưa giặt hoặc sử dụng được đổi size hoặc mẫu trong 7 ngày từ khi nhận. Hàng may đo được hỗ trợ chỉnh sửa miễn phí trong 30 ngày."
                + (q.Contains("ship") || q.Contains("giao") ? " Đơn từ 1.000.000 ₫ được miễn phí giao hàng, dưới mức này phí là 30.000 ₫." : "");
        if (q.Contains("phi ship") || q.Contains("phi giao"))
            return "Đơn từ 1.000.000 ₫ được miễn phí giao hàng, dưới mức này phí là 30.000 ₫.";
        return await Recommend(r, input, turns);
    }

    [HttpPost("chatbot/stream")]
    public async Task Stream(Chat r)
    {
        var answer = await Answer(r);
        Response.ContentType = "text/plain; charset=utf-8";
        Response.Headers.CacheControl = "no-cache";
        foreach (Match m in Regex.Matches(answer, @"\s+|\S+\s*"))
        {
            await Response.WriteAsync(m.Value, HttpContext.RequestAborted);
            await Response.Body.FlushAsync(HttpContext.RequestAborted);
        }
    }
}
