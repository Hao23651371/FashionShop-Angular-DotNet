using FashionShop.Application;
using FashionShop.Domain;
using FashionShop.Infrastructure;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using System.Net;
using System.Text;

// Port 10 kịch bản ChatbotServiceTest.java sang .NET; kiểm tra ID qua header thay vì link tự sinh.
internal static class ChatbotRegression
{
    static void Check(bool result, string name)
    {
        if (!result) throw new InvalidOperationException("Chatbot regression: " + name);
        Console.WriteLine("PASS: " + name);
    }

    public static async Task Run()
    {
        var catalog = new TestCatalog();
        var ai = new TestAi();
        var service = new ChatbotService(catalog, ai);
        Task<ChatAnswer> Ask(string text, long? id = null, Turn[]? history = null) => service.Answer(new(text, id, history), default);

        var sleep = await Ask("gợi ý đồ ngủ");
        Check(sleep.ProductIds == null && sleep.Text.Contains("chưa có đồ ngủ"), "no unrelated products for missing sleepwear");
        Check(ChatIntentParser.MatchesKind("bo pijama lua", ChatIntentParser.Kind("vay ngu")) &&
              !ChatIntentParser.MatchesKind("dam du tiec", "do ngu"), "sleepwear synonyms and category isolation");
        var coupon = await Ask("Có mã giảm giá không?");
        Check(coupon.Text.Contains("SUMMER20") && coupon.Text.Contains("20%") && coupon.Text.Contains("500.000") && coupon.ProductIds == null, "voucher details, not sale");
        var sale = await Ask("Đầm nào đang giảm giá?");
        Check(sale.ProductIds?.Split(',').ToHashSet().SetEquals(["1", "13"]) == true && !sale.Text.Contains("Áo thun"), "sale filtered by category");
        var price = await Ask("dưới 500k");
        Check(price.ProductIds?.Split(',').Length == 5 && price.Text.Contains("1.") && price.Text.Contains("5.") && price.Text.Contains("xấp xỉ"), "price under 500k + labeled nearby alternatives");
        Check(ChatIntentParser.Price("tu 200k den 500k") is { Min: 200000, Max: 500000 } &&
            ChatIntentParser.Price("tren 1 trieu") is { Min: 1000000 } &&
            ChatIntentParser.Price("52kg 1m62") == null &&
            ChatIntentParser.Price("duoi 500.000") is { Max: 500000 }, "range, lower/upper and measurement price parsing");
        var stock = await Ask("Đầm lụa còn size M không?");
        Check(stock.ProductIds == "1" && stock.Text.Contains("S, M, L") && stock.Text.Contains("35 sản phẩm") && stock.Text.Contains("Size M") && stock.Text.Contains("Be"), "named product variant stock");
        var policy = await Ask("chính sách đổi trả của shop thế nào?");
        Check(policy.Text.Contains("7 ngày") && policy.Text.Contains("1900 6868") && policy.Text.Contains("1.000.000") && policy.Text.Contains("30.000"), "store policy with current shipping fee");
        var height = await Ask("Tôi cao 1m62 thì tư vấn đồ phù hợp");
        Check(height.Text.Contains("1m62") && height.Text.Contains("S hoặc M") && height.Text.Contains("cân nặng") &&
            height.ProductIds != null && ai.Prompt!.Contains("PHÂN TÍCH SỐ ĐO"), "height-only advice and clarify missing information");
        var history = new Turn[] { new("user", "Tôi cao 1m62 thì tư vấn đồ phù hợp"), new("assistant", "Cho mình biết cân nặng và giới tính nhé!") };
        var follow = await Ask("Nữ 52kg đi tiệc", history: history);
        Check(follow.Text.Contains("Size M") && follow.Text.Contains("Đầm lụa") && !follow.Text.Contains("Quần short kaki nam") &&
            ai.Prompt!.Contains("1m62") && ai.Prompt.Contains("52kg") && ai.Prompt.Contains("Đi tiệc"), "multi-turn height, weight, gender and occasion");
        var current = await Ask("Mẫu này mình nữ 1m62 52kg mặc vừa không?", 1);
        Check(current.ProductIds == "1" && current.Text.Contains("Size M") && current.Text.Contains("15 cái") && current.Provider == null, "current product exact fit and inventory");
        var description = await Ask("Mẫu này chất liệu gì?", 1);
        Check(description.ProductIds == "1" && description.Text.Contains("Mô tả đầm lụa"), "current product material from database");
        var analyzer = new ChatbotContextAnalyzer();
        var petite = analyzer.Analyze("mình nấm lùn 1m52 muốn hack dáng", []);
        var male = analyzer.Analyze("nam cao 1.75m nặng 72 ký tìm đồ công sở", []);
        var gift = analyzer.Analyze("mua tặng bạn gái sinh nhật", []);
        var stylingTop = analyzer.Analyze("quần jean đen phối áo gì đẹp", []);
        Check(petite.HeightCm == 152 && petite.Gender == null && petite.Shape == BodyShape.Petite && petite.Fashion == FashionContext.BodyFlatter &&
            male.HeightCm == 175 && male.WeightKg == 72 && male.Size?.PrimarySize == "L" && male.Fashion == FashionContext.Office &&
            gift.Gender == "FEMALE" && gift.Fashion == FashionContext.Gift && stylingTop.Styling == StylingTarget.Top, "context analyzer body shape, gender, decimal height, occasion and styling");
        var styling = await Ask("áo sơ mi trắng nên phối với quần nào cho đẹp");
        Check(styling.ProductIds == "12" && styling.Text.Contains("Quần short") && !styling.Text.Contains("Áo sơ mi linen"), "styling targets pants, not source shirt/color");
        var noAi = new ChatbotService(catalog, new TestAi { Available = false });
        var fallback = await noAi.Answer(new("Nữ 1m62 52kg đi tiệc", null, []), default);
        Check(fallback.ProductIds != null && fallback.Provider == null && fallback.Text.Contains("Size M"), "smart fallback when both AI providers unavailable");
        var many = await Ask("Gợi ý 15 món thời trang");
        Check(many.ProductIds?.Split(',').Length == 5 && many.Text.Contains("tối đa 5"), "requested quantity limit");
        var followStock = await Ask("còn màu đen size M?", history: [new("user", "áo thun nam")]);
        Check(followStock.Text.Contains("Đen / M") && followStock.ProductIds?.Split(',').ToHashSet().SetEquals(["8", "9"]) == true, "follow-up color and stock");
        Check(catalog.LastDistance == 0.8, "chatbot cosine threshold (storefront unchanged)");
        await StreamingTests();
    }

    static async Task StreamingTests()
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Chatbot:GeminiKey"] = "test-only", ["Ollama:ChatModel"] = "mock", ["Ollama:Url"] = "http://test.invalid"
        }).Build();
        var factory = new StreamFactory();
        var client = new AiGenerationClient(factory, config, NullLogger<AiGenerationClient>.Instance);
        var chunks = new List<(string Text, string Provider)>();
        var result = await client.StreamAdvice("test", (text, provider) => { chunks.Add((text, provider)); return Task.CompletedTask; }, default);
        Check(result && chunks.Count == 2 && chunks.All(c => c.Provider == "Gemini") &&
            !string.Join("", chunks.Select(c => c.Text)).Contains("https") && factory.Paths[0].Contains("streamGenerateContent"), "Gemini SSE parsing, incremental chunks, unsafe AI link filtered");
        factory.GeminiFails = true;
        chunks.Clear();
        result = await client.StreamAdvice("test", (text, provider) => { chunks.Add((text, provider)); return Task.CompletedTask; }, default);
        Check(result && chunks.Count == 2 && chunks.All(c => c.Provider == "Ollama") && factory.Paths.Last().EndsWith("/api/generate"), "Ollama NDJSON fallback before first Gemini chunk");
    }

    sealed class TestAi : IChatAdvice
    {
        public string? Prompt;
        public bool Available = true;
        public Task<(string? Text, string? Provider)> Advise(string prompt, CancellationToken token)
        {
            Prompt = prompt;
            return Task.FromResult<(string?, string?)>(Available ? ("Bạn có thể phối theo dịp mặc.", "Gemini") : (null, null));
        }
    }

    sealed class TestCatalog : IChatCatalog
    {
        public double LastDistance;
        public IReadOnlyDictionary<long, string> Names { get; } = new Dictionary<long, string> { [1] = "Đầm", [2] = "Áo sơ mi", [3] = "Áo thun", [4] = "Quần" };
        readonly List<Product> products = [
            new() { Id = 1, Name = "Đầm lụa dáng dài màu be", Description = "Mô tả đầm lụa", CategoryId = 1, Price = 1850000, SalePrice = 1590000, Gender = "FEMALE" },
            new() { Id = 2, Name = "Áo sơ mi linen trắng tối giản", CategoryId = 2, Price = 690000, Gender = "UNISEX" },
            new() { Id = 8, Name = "Áo thun cotton basic cổ tròn màu trắng", CategoryId = 3, Price = 290000, Gender = "UNISEX" },
            new() { Id = 9, Name = "Áo thun oversize màu đen in chữ", CategoryId = 3, Price = 390000, SalePrice = 329000, Gender = "UNISEX" },
            new() { Id = 12, Name = "Quần short kaki nam màu xanh rêu", CategoryId = 4, Price = 490000, Gender = "MALE" },
            new() { Id = 13, Name = "Đầm midi hoa nhí màu hồng phấn", CategoryId = 1, Price = 1250000, SalePrice = 990000, Gender = "FEMALE" }
        ];
        readonly List<ProductVariant> variants = [
            V(1, "S", "Be", 12), V(1, "M", "Be", 15), V(1, "L", "Be", 8), V(1, "XL", "Be", 0),
            V(2, "S", "Trắng", 20), V(2, "M", "Trắng", 25), V(2, "L", "Trắng", 18),
            V(8, "S", "Trắng", 30), V(8, "M", "Trắng", 40), V(8, "M", "Đen", 25),
            V(9, "M", "Đen", 22), V(9, "L", "Đen", 26),
            V(12, "M", "Xanh rêu", 14), V(12, "L", "Xanh rêu", 16),
            V(13, "S", "Hồng phấn", 8), V(13, "M", "Hồng phấn", 12), V(13, "L", "Hồng phấn", 6)
        ];
        static ProductVariant V(long id, string size, string color, int stock) => new() { ProductId = id, Size = size, Color = color, StockQuantity = stock, Status = "ACTIVE" };
        public Task<List<Product>> Products(long? id, string gender, CancellationToken token) =>
            Task.FromResult(products.Where(p => (id == null || p.Id == id) && (gender == "" || p.Gender == gender || p.Gender == "UNISEX")).ToList());
        public Task<List<ProductVariant>> Variants(long[] ids, CancellationToken token) => Task.FromResult(variants.Where(v => ids.Contains(v.ProductId)).ToList());
        public Task<List<Coupon>> ActiveCoupons(DateTime now, CancellationToken token) => Task.FromResult(new List<Coupon> {
            new() { Code = "SUMMER20", Name = "Giảm giá mùa hè", DiscountType = "PERCENT", DiscountValue = 20, MinOrderValue = 500000,
                Quantity = 100, UsedCount = 5, EndDate = now.AddDays(10), Status = "ACTIVE" }
        });
        public Task<List<Product>> Semantic(string query, int limit, CancellationToken token, double maxDistance = 0.6)
        {
            LastDistance = maxDistance;
            return Task.FromResult(new List<Product>());
        }
    }

    sealed class StreamFactory : IHttpClientFactory
    {
        public bool GeminiFails;
        public List<string> Paths { get; } = [];
        public HttpClient CreateClient(string name) => new(new Handler(this));
        sealed class Handler(StreamFactory owner) : HttpMessageHandler
        {
            protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            {
                owner.Paths.Add(request.RequestUri!.ToString());
                var gemini = request.RequestUri.Host.Contains("googleapis");
                if (gemini && owner.GeminiFails) return Task.FromResult(new HttpResponseMessage(HttpStatusCode.ServiceUnavailable));
                var content = gemini
                    ? "data: {\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"Mẫu này dễ phối. \"}]}}]}\n\ndata: {\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"https://example.invalid không nên hiển thị. \"}]}}]}\n\ndata: {\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"Bạn có thể thử màu trung tính. \"}]}}]}\n\n"
                    : "{\"response\":\"Bạn hãy thử form thoải mái. \"}\n{\"response\":\"Có thể phối cùng áo khoác. \", \"done\":true}\n";
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(content, Encoding.UTF8, gemini ? "text/event-stream" : "application/x-ndjson") });
            }
        }
    }
}
