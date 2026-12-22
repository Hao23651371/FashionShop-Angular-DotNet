using FashionShop.Domain;
using System.Security.Cryptography;
using System.Net.Mail;

namespace FashionShop.Application;

public sealed class UsersService(IShopRepository data, ShopActor actor, ShopSettings settings, IPasswordHasher passwords) : ShopService(data, actor)
{
    object Row(Account a)
    {
        var u = Data.ProfileByAccount(a.Id);
        return new
        {
            a.Id,
            a.Email,
            fullName = u?.FullName,
            phoneNumber = u?.PhoneNumber,
            a.Role,
            a.Status,
            a.EmailVerified,
            createdAt = a.CreatedAt.Local(),
            lastLoginAt = a.LastLoginAt?.Local()
        };
    }

    public object Users(string? keyword, string? role, string? status, bool? emailVerified, string sortDir = "asc")
    {
        var all = Data.AllAccounts();
        if (sortDir == "desc")
            all.Reverse();
        var filtered = all.Where(a => (keyword == null || a.Email.Contains(keyword, StringComparison.OrdinalIgnoreCase) || a.Id.ToString() == keyword) && (role is null or "ALL" || role == a.Role) && (status is null or "ALL" || status == a.Status) && (emailVerified == null || emailVerified == a.EmailVerified));
        return new
        {
            paged = Page(filtered.Select(Row)),
            stats = new
            {
                totalAccounts = all.Count,
                activeAccounts = all.Count(a => a.Status == "ACTIVE"),
                bannedAccounts = all.Count(a => a.Status == "BANNED"),
                adminAccounts = all.Count(a => a.Role == "ADMIN"),
                staffAccounts = all.Count(a => a.Role == "STAFF"),
                customerAccounts = all.Count(a => a.Role == "CUSTOMER")
            }
        };
    }

    public record NewUser(string Email, string Password, string Role, string Status, bool EmailVerified);
    public record RoleInput(string Role);
    public object Create(NewUser r)
    {
        var email = r.Email.Trim().ToLowerInvariant();
        Check(email.Length <= 150 && MailAddress.TryCreate(email, out var mail) && mail.Address == email && !string.IsNullOrWhiteSpace(r.Password));
        Check(r.Role is "ADMIN" or "STAFF" or "CUSTOMER" && r.Status is "ACTIVE" or "BANNED");
        using var tx = Data.BeginTransaction();
        var a = new Account
        {
            Email = email,
            Password = passwords.HashPassword(r.Password),
            Role = r.Role,
            Status = r.Status,
            EmailVerified = r.EmailVerified,
            CreatedAt = Now
        };
        Data.Add(a);
        Data.SaveChanges();
        Data.Add(new UserProfile { FullName = email.Split('@')[0], AccountId = a.Id });
        Data.SaveChanges();
        tx.Commit();
        return Row(a);
    }

    // Hai quản trị viên không thể đồng thời khóa hoặc hạ quyền lẫn nhau.
    IShopTransaction BeginAdminChange()
    {
        var tx = Data.BeginTransaction(System.Data.IsolationLevel.Serializable);
        try
        {
            Check(Data.ActiveAdmin(Aid),
                "Bạn không còn quyền quản lý tài khoản", 403);
            return tx;
        }
        catch
        {
            tx.Dispose();
            throw;
        }
    }

    Account Other(long id)
    {
        Check(id != Aid, "Không thể thao tác trên chính mình");
        var a = Get(Data.Find<Account>(id));
        Check(a.Role != "ADMIN" || a.Status != "ACTIVE" || Data.OtherActiveAdmin(id), "Cần giữ quản trị viên");
        return a;
    }

    void Revoke(long id)
    {
        foreach (var s in Data.AccountSessions(id))
            s.Revoked = true;
    }

    public object Reset(long id)
    {
        var a = Other(id);
        var password = settings.IsDevelopment ? "FashionShop@123" : Convert.ToHexString(RandomNumberGenerator.GetBytes(16));
        a.Password = passwords.HashPassword(password);
        Revoke(id);
        Data.SaveChanges();
        return new
        {
            message = "Đã đặt lại mật khẩu",
            defaultPassword = password
        };
    }

    public object Role(long id, RoleInput r)
    {
        using var tx = BeginAdminChange();
        Check(r.Role is "ADMIN" or "STAFF" or "CUSTOMER");
        var a = Other(id);
        a.Role = r.Role;
        Revoke(id);
        Data.SaveChanges();
        tx.Commit();
        return Row(a);
    }

    public object Toggle(long id)
    {
        using var tx = BeginAdminChange();
        var a = Other(id);
        var uid = Get(Data.ProfileByAccount(id)).Id;
        if (a.Status == "ACTIVE")
            Check(!Data.UserHasOpenOrders(uid), "Còn đơn chưa hoàn tất");
        a.Status = a.Status == "ACTIVE" ? "BANNED" : "ACTIVE";
        Revoke(id);
        Data.SaveChanges();
        tx.Commit();
        return Row(a);
    }

    public object Delete(long id)
    {
        using var tx = BeginAdminChange();
        var a = Other(id);
        var u = Get(Data.ProfileByAccount(id));
        Check(!Data.UserHasOrders(u.Id), "Đã có đơn hàng", 409);
        Data.RemoveUserDependents(u.Id, id);
        foreach (var h in Data.HistoryByUser(u.Id))
            h.PerformedById = null;
        Data.Remove(u);
        Data.Remove(a);
        Data.SaveChanges();
        tx.Commit();
        return Done();
    }
}
