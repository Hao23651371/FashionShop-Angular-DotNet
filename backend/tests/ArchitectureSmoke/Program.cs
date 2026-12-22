using FashionShop.Application;
using FashionShop.Domain;
using FashionShop.Infrastructure;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using System.Net;
using System.Text.Json;

static void Assert(bool condition, string message)
{
    if (!condition) throw new InvalidOperationException(message);
}

var store = new FakeOrders();
var lifecycle = new OrderLifecycle(store);
var order = new Orders { Id = 1, Status = "PENDING", PaymentMethod = "E_WALLET", PaymentStatus = "UNPAID", CouponId = 3 };
Assert(OrderRules.WalletLifetime == TimeSpan.FromMinutes(10) && OrderRules.WaitingForWallet(order), "Wallet rule");
lifecycle.Stock(store.ItemVariant, -2, order.Id);
Assert(store.ItemVariant.StockQuantity == 3 && store.History[0].Type == "SALE", "Deduct stock");
lifecycle.Cancel(order, "Expired", null);
Assert(order.Status == "CANCELLED" && order.PaymentStatus == "FAILED" && order.CancelledAt != null, "Cancel wallet");
Assert(store.ItemVariant.StockQuantity == 5 && store.ItemVariant.Version == 2 && store.History[1].Type == "CANCELLED_ORDER", "Restore stock and log");
Assert(store.ItemCoupon.UsedCount == 0, "Restore coupon");
try { lifecycle.Cancel(order, null, null); throw new Exception("Repeated cancel allowed"); }
catch (Fault e) { Assert(e.Status == 400 && store.History.Count == 2, "Repeated cancel rejected"); }
try { lifecycle.Stock(store.ItemVariant, -6, order.Id); throw new Exception("Negative stock allowed"); }
catch (Fault e) { Assert(e.Status == 409 && store.ItemVariant.StockQuantity == 5, "Negative stock rejected"); }
Console.WriteLine("PASS: wallet, order lifecycle, stock, coupon");

var catalog = new FakeCatalog();
var ai = new FakeAdvice();
var chat = new ChatbotService(catalog, ai);
var greeting = await chat.Answer(new("hello", null, null), default);
Assert(greeting.ProductIds == null && ai.Calls == 0 && catalog.Calls == 0, "Greeting bypasses AI and database");
var advice = await chat.Answer(new("polo nam 300k", null, null), default);
Assert(advice.ProductIds == "7,8" && advice.Provider == null && advice.Text.Contains("xấp xỉ") && ai.Calls == 0, "Price filter and clearly labeled alternatives");
var stock = await chat.Answer(new("polo nam size M", null, null), default);
Assert(stock.ProductIds != null && stock.Provider == null && stock.Text.Contains("5") && ai.Calls == 0, "Stock reply bypasses AI");
Console.WriteLine("PASS: chatbot greeting, recommendations, stock and provider headers");
await ChatbotRegression.Run();
await LayerRegression.Run();

var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
{
    ["N8n:OtpWebhook"] = "http://test.invalid/otp",
    ["Chatbot:GeminiKey"] = "test-only"
}).Build();
var factory = new FakeHttpFactory();
var embeddings = new GeminiEmbeddingClient(factory, configuration);
var vector = await embeddings.Product("Polo", "cotton", default);
Assert(JsonSerializer.Deserialize<float[]>(vector)?.Length == 1024 && factory.Body!.Contains("title: Polo | text: cotton") && factory.Body.Contains("outputDimensionality") && !factory.Body.Contains("test-only"), "Gemini document embedding");
await embeddings.Query("shirt", default);
Assert(factory.Body!.Contains("task: search result | query: shirt"), "Gemini query embedding");
var otp = new OtpDeliveryService(configuration, factory, NullLogger<OtpDeliveryService>.Instance);
Assert(await otp.Send("demo@example.com", "123456", "Demo"), "OTP registration");
Assert(factory.Body!.Contains("REGISTER_OTP") && factory.Body.Contains("123456") && !factory.Body.Contains("{{OTP_CODE}}"), "Registration template");
Assert(await otp.Send("demo@example.com", "654321", "Demo", true), "OTP reset");
Assert(factory.Body!.Contains("RESET_PASSWORD_OTP") && factory.Body.Contains("654321"), "Reset template");
Console.WriteLine("PASS: Gemini embedding request and both embedded OTP templates (mock HTTP)");

sealed class FakeOrders : IOrderLifecycleStore
{
    public ProductVariant ItemVariant { get; } = new() { Id = 2, StockQuantity = 5 };
    public Coupon ItemCoupon { get; } = new() { Id = 3, UsedCount = 1 };
    public List<StockHistory> History { get; } = [];
    public IReadOnlyList<OrderItem> Items(long orderId) => [new() { OrderId = orderId, VariantId = 2, Quantity = 2 }];
    public ProductVariant? Variant(long id) => id == 2 ? ItemVariant : null;
    public Coupon? Coupon(long id) => id == 3 ? ItemCoupon : null;
    public void AddHistory(StockHistory history) => History.Add(history);
}

sealed class FakeCatalog : IChatCatalog
{
    public int Calls;
    public IReadOnlyDictionary<long,string> Names { get; } = new Dictionary<long,string> { [1] = "Polo" };
    readonly Product product = new() { Id = 7, Name = "Polo", CategoryId = 1, Gender = "MALE", Price = 250000 };
    public Task<List<Product>> Products(long? productId, string gender, CancellationToken token)
    {
        Calls++;
        return Task.FromResult(new List<Product> { product, new() { Id = 8, Name = "Polo premium", CategoryId = 1, Gender = "MALE", Price = 500000 } });
    }
    public Task<List<ProductVariant>> Variants(long[] ids, CancellationToken token) =>
        Task.FromResult(ids.Select(id => new ProductVariant { Id = id, ProductId = id, Color = "Black", Size = "M", StockQuantity = 5 }).ToList());
    public Task<List<Coupon>> ActiveCoupons(DateTime now, CancellationToken token) => Task.FromResult(new List<Coupon> { new() { Code = "TEST" } });
    public Task<List<Product>> Semantic(string query, int limit, CancellationToken token, double maxDistance = 0.6) => Task.FromResult(new List<Product> { product });
}

sealed class FakeAdvice : IChatAdvice
{
    public int Calls;
    public Task<(string? Text, string? Provider)> Advise(string prompt, CancellationToken token)
    {
        Calls++;
        return Task.FromResult<(string?, string?)>(("Try a Polo.", "Gemini"));
    }
}

sealed class FakeHttpFactory : IHttpClientFactory
{
    public string? Body;
    public HttpClient CreateClient(string name) => new(new Handler(this));
    sealed class Handler(FakeHttpFactory factory) : HttpMessageHandler
    {
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            factory.Body = await request.Content!.ReadAsStringAsync(cancellationToken);
            var body = request.RequestUri!.AbsolutePath == "/v1beta/models/gemini-embedding-2:embedContent" && request.Headers.Contains("x-goog-api-key")
                ? JsonSerializer.Serialize(new { embedding = new { values = Enumerable.Repeat(0.03125f, 1024) } })
                : "{}";
            return new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(body, System.Text.Encoding.UTF8, "application/json") };
        }
    }
}
