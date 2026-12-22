using FashionShop.Domain;
using System.Text.Json;

namespace FashionShop.Application;

public interface IProductIndexer
{
    void Schedule(long id, bool category = false);
}

public interface IImageStore
{
    Task<string?> Upload(Stream image);
}

public interface IEmbeddingIndex
{
    Task<object> Rebuild(bool force, CancellationToken token);
}

public interface IReportAdvice
{
    Task<string?> Gemini(string prompt, bool chat, CancellationToken token);
}

public interface IReportGenerator
{
    byte[] Coupons(List<Coupon> rows, Func<Coupon, string> state);
    byte[] Statistics(JsonElement report);
    byte[] Daily(JsonElement report, string? note, List<string[]> stock, List<string[]> orders);
    string Label(string value);
}

public interface IOtpDelivery
{
    Task<bool> Send(string email, string code, string? name, bool reset = false);
}

public interface IPasswordHasher
{
    string HashPassword(string password);
    bool Verify(string password, string hash);
}

public interface IAccessTokenIssuer
{
    string Issue(Account account, UserProfile profile, DateTime start);
}

public interface IAuthCache
{
    T? Get<T>(string key) where T : class;
    void Set<T>(string key, T value, TimeSpan lifetime) where T : class;
    void Remove(string key);
}
