using FashionShop.Application;
using FashionShop.Domain;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;
using System.Reflection;
using System.Text.Json;

// Exercises business rules through the new repository boundary without writing to PostgreSQL.
public static class LayerRegression
{
    static void Assert(bool condition, string message)
    {
        if (!condition) throw new InvalidOperationException(message);
    }

    static JsonElement Json(object value) => JsonSerializer.SerializeToElement(value, JsonSerializerOptions.Web);

    public static async Task Run()
    {
        var references = typeof(ShopService).Assembly.GetReferencedAssemblies().Select(a => a.Name!).ToArray();
        Assert(!references.Any(a => a.StartsWith("Microsoft.EntityFrameworkCore") ||
            a.StartsWith("Microsoft.AspNetCore") || a.StartsWith("Npgsql") || a == "FashionShop.Infrastructure"),
            "Application must not reference EF, ASP.NET, PostgreSQL or Infrastructure");
        Assert(typeof(IShopRepository).GetMethods().All(m => !typeof(IQueryable).IsAssignableFrom(m.ReturnType)),
            "Repository cannot expose deferred database queries");
        var controllers = typeof(ShopController).Assembly.GetTypes()
            .Where(t => typeof(ShopController).IsAssignableFrom(t) && !t.IsAbstract).ToArray();
        Assert(controllers.Length == 5 && controllers.All(t => t.GetConstructors().All(c =>
            c.GetParameters().All(p => p.ParameterType.Namespace != "FashionShop.Infrastructure"))),
            "Controllers depend on application services, not Infrastructure");
        var actions = controllers.SelectMany(t => t.GetMethods())
            .Count(m => m.GetCustomAttributes<HttpMethodAttribute>().Any());
        Assert(actions == 106, "All original HTTP actions are preserved: " + actions);

        var data = DispatchProxy.Create<IShopRepository, RepositoryStub>();
        var stub = (RepositoryStub)(object)data;
        var actor = new ShopActor(11, 22, "CUSTOMER");
        var settings = new ShopSettings(true, true, "TEST", null, "123", "Demo");
        var product = new Product { Id = 1, CategoryId = 1, Name = "Polo", Price = 600000, SalePrice = 500000, Status = "ACTIVE" };
        var variant = new ProductVariant { Id = 2, ProductId = 1, Size = "M", Color = "Đen", Status = "ACTIVE", StockQuantity = 3 };
        var coupon = new Coupon { Id = 3, Code = "SALE10", Status = "ACTIVE", DiscountType = "PERCENT", DiscountValue = 10,
            Quantity = 10, PerUserLimit = 1, StartDate = DateTime.UtcNow.AddDays(-1), EndDate = DateTime.UtcNow.AddDays(1) };
        var account = new Account { Id = actor.AccountId, Email = "demo@example.com", Role = "CUSTOMER", Status = "ACTIVE", Password = "hashed" };
        var profile = new UserProfile { Id = actor.ProfileId, AccountId = account.Id, FullName = "Demo" };
        var cart = new CartItem { Id = 9, UserProfileId = actor.ProfileId, VariantId = 2, Quantity = 1 };
        RefreshSession? refresh = null;
        Orders? idempotent = null;
        var notifier = new TestNotifier();
        var tx = new TestTransaction();
        stub.Handlers = (method, args) => method.Name switch
        {
            "Find" when method.GetGenericArguments()[0] == typeof(ProductVariant) => variant,
            "Find" when method.GetGenericArguments()[0] == typeof(UserProfile) => profile,
            "Find" when method.GetGenericArguments()[0] == typeof(Account) => account,
            "VisibleProduct" => product,
            "VisibleCartLines" => new List<CartLineData> { new(cart.Id, product, variant, cart.Quantity) },
            "FindCouponCode" => coupon,
            "CouponUses" => 0,
            "UserHasOrders" => false,
            "UserAddresses" => new List<ShippingAddress>(),
            "ActiveCoupons" => new List<Coupon> { coupon },
            "CartItem" => cart,
            "LockCart" or "BeginTransaction" => tx,
            "IdempotentOrder" => idempotent,
            "FindAccount" => Task.FromResult<Account?>(account),
            "AccountByCredential" => account,
            "ProfileByAccount" => profile,
            "SessionByHash" => refresh,
            "SaveChanges" => null,
            "Add" when args[0] is RefreshSession session => Capture(session),
            "IsRetryableTransaction" or "IsConcurrencyConflict" => false,
            _ => throw new InvalidOperationException("Unexpected repository method: " + method.Name)
        };
        object? Capture(RefreshSession session) { refresh = session; return null; }
        var checkout = new CheckoutService(data, actor, settings, new OrderLifecycle(new UnusedOrderStore()), notifier);
        var cartResult = Json(checkout.Cart());
        Assert(cartResult.GetProperty("subtotal").GetDecimal() == 500000 &&
            cartResult.GetProperty("shippingFee").GetDecimal() == 30000, "Cart subtotal and shipping");
        var added = Json(checkout.Add(new(variant.Id, 100)));
        Assert(added.GetProperty("cartCount").GetInt32() == 3 && tx.Committed &&
            added.GetProperty("shippingFee").GetDecimal() == 0, "Cart stock clamp, lock and free shipping");
        var applied = Json(checkout.Apply(new("sale10", variant.Id, 2)));
        Assert(applied.GetProperty("valid").GetBoolean() && applied.GetProperty("discountAmount").GetDecimal() == 100000 &&
            applied.GetProperty("totalAmount").GetDecimal() == 900000, "Coupon and shipping calculation");
        try { checkout.Apply(new("sale10", variant.Id, 4)); throw new Exception("Allowed checkout over stock"); }
        catch (Fault f) { Assert(f.Status == 409, "Stock conflict"); }
        // Identical idempotency payload returns the existing order without a new write or webhook.
        var request = new CheckoutService.PlaceInput("Demo", "0901234567", null, "Test", false, null, "COD", null, variant.Id, 1);
        idempotent = new Orders { Id = 5, OrderCode = "FS-TEST", RequestHash = Convert.ToHexString(
            System.Security.Cryptography.SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(request))) };
        var placed = Json(await checkout.Place(request, "test-key"));
        Assert(placed.GetProperty("orderId").GetInt64() == 5 && notifier.Calls == 0, "Order idempotency");
        try { await checkout.Place(request with { Note = "changed" }, "test-key"); throw new Exception("Allowed different payload"); }
        catch (Fault f) { Assert(f.Status == 409, "Idempotency hash conflict"); }

        var auth = new AuthService(data, actor, settings, new TestTokenIssuer(), new TestAuthCache(),
            new TestOtp(), new TestPasswordHasher());
        var login = (AuthSessionResult)auth.Login(new("demo@example.com", "password"));
        Assert(login.Seconds == 7 * 24 * 60 * 60 && login.NoStore && refresh != null && refresh.Hash != login.RefreshToken,
            "Refresh token lifetime, hashing and no-store");
        var first = refresh!;
        var renewed = (AuthSessionResult)auth.Refresh(login.RefreshToken);
        Assert(first.Revoked && refresh!.Family == first.Family && refresh.ExpiresAt == first.ExpiresAt &&
            renewed.RefreshToken != login.RefreshToken, "Refresh rotation and absolute expiry");
        var access = new AccountAccessService(data);
        Assert(await access.Valid(account.Id, "CUSTOMER") && !await access.Valid(account.Id, "ADMIN"), "Role validation");
        account.Status = "BANNED";
        try { await access.Valid(account.Id, "CUSTOMER"); throw new Exception("Allowed banned account"); }
        catch (Fault f) { Assert(f.Status == 403, "Banned account rejected"); }

        Console.WriteLine("PASS: layer boundaries, 106 HTTP actions, cart, coupon, idempotency, login, refresh, role validation");
    }

    public class RepositoryStub : DispatchProxy
    {
        public Func<MethodInfo, object?[], object?> Handlers = (_, _) => throw new NotImplementedException();
        protected override object? Invoke(MethodInfo? targetMethod, object?[]? args) => Handlers(targetMethod!, args ?? []);
    }
    sealed class TestTransaction : IShopTransaction
    {
        public bool Committed;
        public void Commit() => Committed = true;
        public void Dispose() { }
    }
    sealed class TestNotifier : IOrderNotifier
    {
        public int Calls;
        public Task Notify(Orders order, string type = "ORDER_STATUS_UPDATED") { Calls++; return Task.CompletedTask; }
    }
    sealed class UnusedOrderStore : IOrderLifecycleStore
    {
        public IReadOnlyList<OrderItem> Items(long orderId) => throw new NotImplementedException();
        public ProductVariant? Variant(long id) => throw new NotImplementedException();
        public Coupon? Coupon(long id) => throw new NotImplementedException();
        public void AddHistory(StockHistory history) => throw new NotImplementedException();
    }
    sealed class TestTokenIssuer : IAccessTokenIssuer
    {
        public string Issue(Account account, UserProfile profile, DateTime start) => "test-token";
    }
    sealed class TestAuthCache : IAuthCache
    {
        public T? Get<T>(string key) where T : class => null;
        public void Set<T>(string key, T value, TimeSpan lifetime) where T : class { }
        public void Remove(string key) { }
    }
    sealed class TestOtp : IOtpDelivery
    {
        public Task<bool> Send(string email, string code, string? name, bool reset = false) => Task.FromResult(true);
    }
    sealed class TestPasswordHasher : IPasswordHasher
    {
        public string HashPassword(string password) => "hashed";
        public bool Verify(string password, string hash) => password == "password" && hash == "hashed";
    }
}
