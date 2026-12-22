using FashionShop.Domain;

namespace FashionShop.Application;

// Thông tin người gọi do tầng API cung cấp, không phụ thuộc HttpContext.
public sealed record ShopActor(long AccountId, long ProfileId, string? Role, int Page = 1,
    int? PageSize = null, CancellationToken Cancellation = default);

public abstract class ShopService(IShopRepository data, ShopActor actor)
{
    protected IShopRepository Data => data;
    protected ShopActor Actor => actor;
    protected long Uid => actor.ProfileId;
    protected long Aid => actor.AccountId;
    protected static DateTime Now => DateTime.UtcNow;

    protected static T Get<T>(T? value) where T : class =>
        value ?? throw new Fault(404, "Không tìm thấy dữ liệu");

    protected static void Check(bool ok, string message = "Dữ liệu chưa hợp lệ", int status = 400)
    {
        if (!ok) throw new Fault(status, message);
    }

    protected object Page<T>(IEnumerable<T> rows, int size = 10)
    {
        var page = Actor.Page;
        var pageSize = Actor.PageSize ?? size;
        var list = rows.ToList();
        return new
        {
            items = list.Skip((int)Math.Min(int.MaxValue, (page - 1L) * pageSize)).Take(pageSize),
            page,
            pageSize,
            totalItems = list.Count,
            totalPages = (list.Count + pageSize - 1) / pageSize
        };
    }

    protected static object Done(string message = "Thành công") => new { success = true, message };
}

public sealed record ShopSettings(bool IsDevelopment, bool DemoOtp, string? BankId, string? BankName,
    string? BankAccount, string? BankHolder);

public sealed record ShopFile(byte[] Bytes, string ContentType, string? Name = null);

// Trạng thái phát hành token; tầng API chịu trách nhiệm gắn cookie và HTTP headers.
public sealed record AuthSessionResult(object Body, string RefreshToken, int Seconds, bool NoStore);
public sealed record AuthError(int Status, string Message, bool IncludeErrors);
public sealed record HealthResult(bool Connected, object Body);
