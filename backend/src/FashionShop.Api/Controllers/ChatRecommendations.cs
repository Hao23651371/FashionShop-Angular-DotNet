using System.Text.Json;
using System.Globalization;

public sealed partial class CatalogController
{
    // Tách yêu cầu mua hàng khỏi lời chào, giữ nguyên tiếng Việt khi gửi cho AI.
    static string Kind(string q) => Regex.Match(q,
        @"\b(ao so mi|so mi|ao thun|ao khoac|ao len|polo|blazer|cardigan|vest|dam|chan vay|vay|quan jean|quan tay|quan short|jogger|quan|ao|do tap|giay|balo|tui xach)\b").Value;

    static decimal? Budget(string q)
    {
        var m = Regex.Match(q, @"\b(\d{1,7}(?:[.,]\d{1,3})?)\s*(k|nghin|ngan|trieu|tr|dong|d)\b");
        if (!m.Success) return null;
        var unit = m.Groups[2].Value;
        var amount = m.Groups[1].Value.Replace(',', '.');
        if (unit is "d" or "dong") amount = amount.Replace(".", "");
        return decimal.Parse(amount, CultureInfo.InvariantCulture) * (unit switch
        {
            "trieu" or "tr" => 1000000, "k" or "nghin" or "ngan" => 1000, _ => 1
        });
    }

    async Task<string> Recommend(Chat request, string input, IEnumerable<string> history)
    {
        var q = Fold(input);
        bool Has(string pattern) => Regex.IsMatch(q, @"\b(" + pattern + @")\b");
        var kind = Kind(q);
        var hiking = Has("di nui|leo nui|trekking|da ngoai|di rung|hiking");
        var sale = Has("sale|giam gia|khuyen mai");
        var budget = Budget(q);
        var size = Regex.Match(q, @"\b(xs|s|m|l|xl|xxl|2xl|3xl)\b").Value.ToUpperInvariant();
        // Giữ dấu khi nhận diện màu: “tìm đồ” khác “tím”, “đỏ” và “đến” khác “đen”.
        var original = input.ToLowerInvariant().Normalize();
        var color = Fold(Regex.Match(original,
            @"\b(xanh navy|xanh rêu|xanh reu|xanh|đen|den|trắng|trang|đỏ|hồng|hong|kem|be|nâu|nau|xám|xam|tím|vàng|vang)\b").Value);
        if (color == "") color = Regex.Match(q, @"\bmau (tim|do)\b").Groups[1].Value;
        var gender = Has("nam") ? "MALE" : Has("nu") ? "FEMALE" : "";
        var stock = Has("size|ton kho|con hang|con mau|kich co|con khong|con bao nhieu") || size != "";
        var previous = (request.History ?? []).Where(t => t.Role == "user" && !string.IsNullOrWhiteSpace(t.Content))
            .TakeLast(3).Reverse().Select(t => Fold(Clip(t.Content, 350))).ToList();
        // Ví dụ “còn màu đen size M?” sau “áo thun nam”.
        if (kind == "" && !hiking && (stock || color != "" || budget != null || gender != "" || Has("loai khac|mau khac|re hon")))
        {
            foreach (var last in previous)
            {
                kind = Kind(last);
                hiking = Regex.IsMatch(last, @"\b(di nui|leo nui|trekking|da ngoai|di rung|hiking)\b");
                if (gender == "") gender = Regex.IsMatch(last, @"\bnam\b") ? "MALE" : Regex.IsMatch(last, @"\bnu\b") ? "FEMALE" : "";
                budget ??= Budget(last);
                if (kind != "" || hiking) break;
            }
        }
        if (stock && kind == "" && !hiking && request.ProductId == null && color == "" && size == "")
            return "Bạn muốn kiểm tra mẫu nào? Gửi mình tên sản phẩm, màu và size nhé.";

        var token = HttpContext.RequestAborted;
        var query = Visible;
        if (request.ProductId is long id) query = query.Where(p => p.Id == id);
        if (gender != "") query = query.Where(p => p.Gender == gender || p.Gender == "UNISEX");
        var products = (await query.ToListAsync(token)).Where(p =>
            (!sale || p.Current() < p.Price) && (budget == null || p.Current() <= budget) &&
            (request.ProductId != null || kind == "" || Fold(p.Name + " " + Names[p.CategoryId]).Contains(kind))).ToList();

        // Vector xếp hạng theo mục đích sử dụng. Giá, tồn kho và biến thể luôn lấy trực tiếp từ PostgreSQL.
        var semantic = request.ProductId == null && (hiking || (kind == "" && !sale && budget == null && color == "" && size == ""));
        var ranked = semantic ? (await Semantic(hiking ? "Đi leo núi: áo thun thể thao, quần jogger, áo khoác" : input, 12))
            .Select(p => p.Id).ToList() : new List<long>();
        int Trail(Product p)
        {
            var name = Fold(p.Name);
            if (name.Contains("the thao")) return 0;
            if (name.Contains("jogger")) return 1;
            if (name.Contains("ao khoac") && !name.Contains("blazer")) return 2;
            return 3;
        }
        if (hiking && request.ProductId == null) products = products.Where(p => Trail(p) < 3).ToList();
        else if (semantic && gender == "" && !Has("san pham|hang moi|goi y|tu van"))
            products = products.Where(p => ranked.Contains(p.Id) || Fold(p.Name).Contains(q)).ToList();

        var ids = products.Select(p => p.Id).ToArray();
        var variants = (await Db.ProductVariants.Where(v => ids.Contains(v.ProductId) && v.Status == "ACTIVE" && v.StockQuantity > 0)
            .ToListAsync(token)).Where(v => (size == "" || v.Size.Equals(size, StringComparison.OrdinalIgnoreCase))
                && (color == "" || Fold(v.Color).Contains(color))).ToLookup(v => v.ProductId);
        var rows = products.Where(p => variants.Contains(p.Id))
            .OrderBy(p => hiking ? Trail(p) : 0)
            .ThenBy(p => Fold(p.Name).Contains(q) ? -1 : ranked.Contains(p.Id) ? ranked.IndexOf(p.Id) : int.MaxValue)
            .ThenBy(p => p.Current()).ThenBy(p => p.Id).Take(4).ToList();
        if (rows.Count == 0)
            return "Mình chưa tìm được mẫu còn hàng phù hợp. Bạn muốn thử loại khác, đổi màu, size hoặc khoảng giá không?";

        // Thẻ sản phẩm lấy ID đã kiểm tra, không phụ thuộc vào đường dẫn do mô hình tự sinh.
        Response.Headers["X-Product-Ids"] = string.Join(",", rows.Select(p => p.Id));
        if (stock || color != "")
            return string.Join("\n", rows.Select(p => p.Name + " — " + Money(p.Current()) + "\n" +
                string.Join(", ", variants[p.Id].OrderBy(v => v.Id).Select(v => $"{v.Color} / {v.Size}: {v.StockQuantity}"))));
        var facts = string.Join("\n", rows.Select(p => $"{p.Name} — {Money(p.Current())}"));
        var fallback = hiking
            ? "Đi núi nhẹ, bạn có thể ưu tiên đồ co giãn, dễ vận động và mang thêm một lớp áo khi trời lạnh."
            : "Mình tìm được những mẫu còn hàng sau:";
        var prompt = "Tư vấn thời trang bằng tiếng Việt trong 2 câu ngắn. Chỉ gợi ý cách phối các mẫu trong danh sách. " +
            "Không đưa link, giá, số lượng, không tự suy diễn tính năng chuyên dụng. Trả lời bằng văn bản thuần.\n" +
            string.Join("\n", history) + "\nKhách: " + input + "\nDanh sách còn hàng:\n" + facts;
        if (hiking) prompt += "\nĐây là đồ thời trang mặc đi dã ngoại nhẹ, không cam kết chống nước hay bảo hộ.";
        var advice = await ChatAdvice(prompt);
        return (advice ?? fallback) + (hiking ? "\nShop chưa xác nhận các mẫu này là đồ leo núi chuyên dụng." : "") + "\n\n" + facts;
    }

    // Lỗi Gemini không được bỏ qua Qwen. Nếu cả hai lỗi, trả kết quả tra cứu thật.
    async Task<string?> ChatAdvice(string prompt)
    {
        var log = HttpContext.RequestServices.GetRequiredService<ILogger<CatalogController>>();
        var token = HttpContext.RequestAborted;
        foreach (var provider in new[] { "Gemini", "Ollama" })
        {
            try
            {
                string? text;
                if (provider == "Gemini") text = await Gemini(prompt, chat: true);
                else
                {
                    if (Config["Ollama:ChatModel"] is not { Length: > 0 } model) continue;
                    using var client = Client();
                    client.Timeout = TimeSpan.FromSeconds(30);
                    using var res = await client.PostAsJsonAsync(Ollama + "/api/generate", new
                    {
                        model, prompt, stream = false, options = new { temperature = 0.2, num_predict = 160, num_ctx = 2048 }
                    }, token);
                    res.EnsureSuccessStatusCode();
                    text = (await res.Content.ReadFromJsonAsync<JsonElement>(token)).GetProperty("response").GetString();
                }
                if (string.IsNullOrWhiteSpace(text) || Regex.IsMatch(text, @"https?:|/shop/|₫|\d+\s*(đồng|k\b)")) continue;
                Response.Headers["X-Chat-Provider"] = provider;
                return text.Trim();
            }
            catch (Exception ex) when (!token.IsCancellationRequested && ex is HttpRequestException or JsonException or TaskCanceledException or KeyNotFoundException or InvalidOperationException)
            {
                log.LogWarning("{Provider} unavailable: {Reason}", provider, ex.GetType().Name);
            }
        }
        return null;
    }
}
