using Microsoft.AspNetCore.Authorization;
using System.Net.Mail;

[Authorize(Roles = "ADMIN")]
public sealed class UsersController(Shop db) : ShopController(db)
{
    object Row(Account a)
    {
        var u = Db.UserProfiles.SingleOrDefault(u => u.AccountId == a.Id);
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

    [HttpGet("admin/users")]
    public object Users(string? keyword, string? role, string? status, bool? emailVerified, string sortDir = "asc")
    {
        var all = Db.Accounts.OrderBy(a => a.Id).ToList();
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
    [HttpPost("admin/users")]
    public object Create(NewUser r)
    {
        var email = r.Email.Trim().ToLowerInvariant();
        Check(email.Length <= 150 && MailAddress.TryCreate(email, out var mail) && mail.Address == email && !string.IsNullOrWhiteSpace(r.Password));
        Check(r.Role is "ADMIN" or "STAFF" or "CUSTOMER" && r.Status is "ACTIVE" or "BANNED");
        using var tx = Db.Database.BeginTransaction();
        var a = new Account
        {
            Email = email,
            Password = BCrypt.Net.BCrypt.HashPassword(r.Password),
            Role = r.Role,
            Status = r.Status,
            EmailVerified = r.EmailVerified,
            CreatedAt = Now
        };
        Db.Add(a);
        Db.SaveChanges();
        Db.Add(new UserProfile { FullName = email.Split('@')[0], AccountId = a.Id });
        Db.SaveChanges();
        tx.Commit();
        return StatusCode(201, Row(a));
    }

    // Hai quản trị viên không thể đồng thời khóa hoặc hạ quyền lẫn nhau.
    Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction BeginAdminChange()
    {
        var tx = Db.Database.BeginTransaction(System.Data.IsolationLevel.Serializable);
        try
        {
            Check(Db.Accounts.Any(a => a.Id == Aid && a.Role == "ADMIN" && a.Status == "ACTIVE"),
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
        var a = Get(Db.Accounts.Find(id));
        Check(a.Role != "ADMIN" || a.Status != "ACTIVE" || Db.Accounts.Any(x => x.Role == "ADMIN" && x.Status == "ACTIVE" && x.Id != id), "Cần giữ quản trị viên");
        return a;
    }

    void Revoke(long id)
    {
        foreach (var s in Db.RefreshSessions.Where(s => s.AccountId == id))
            s.Revoked = true;
    }

    [HttpPost("admin/users/{id}/reset-password")]
    public object Reset(long id)
    {
        var a = Other(id);
        var password = HttpContext.RequestServices.GetRequiredService<IWebHostEnvironment>().IsDevelopment() ? "FashionShop@123" : Convert.ToHexString(RandomNumberGenerator.GetBytes(16));
        a.Password = BCrypt.Net.BCrypt.HashPassword(password);
        Revoke(id);
        Db.SaveChanges();
        return new
        {
            message = "Đã đặt lại mật khẩu",
            defaultPassword = password
        };
    }

    [HttpPatch("admin/users/{id}/role")]
    public object Role(long id, RoleInput r)
    {
        using var tx = BeginAdminChange();
        Check(r.Role is "ADMIN" or "STAFF" or "CUSTOMER");
        var a = Other(id);
        a.Role = r.Role;
        Revoke(id);
        Db.SaveChanges();
        tx.Commit();
        return Row(a);
    }

    [HttpPatch("admin/users/{id}/toggle-status")]
    public object Toggle(long id)
    {
        using var tx = BeginAdminChange();
        var a = Other(id);
        var uid = Get(Db.UserProfiles.SingleOrDefault(x => x.AccountId == id)).Id;
        if (a.Status == "ACTIVE")
            Check(!Db.Orders.Any(o => o.UserProfileId == uid && o.Status != "CANCELLED" && o.Status != "COMPLETED"), "Còn đơn chưa hoàn tất");
        a.Status = a.Status == "ACTIVE" ? "BANNED" : "ACTIVE";
        Revoke(id);
        Db.SaveChanges();
        tx.Commit();
        return Row(a);
    }

    [HttpDelete("admin/users/{id}")]
    public object Delete(long id)
    {
        using var tx = BeginAdminChange();
        var a = Other(id);
        var u = Get(Db.UserProfiles.SingleOrDefault(x => x.AccountId == id));
        Check(!Db.Orders.Any(o => o.UserProfileId == u.Id), "Đã có đơn hàng", 409);
        Db.RemoveRange(Db.CartItems.Where(i => i.UserProfileId == u.Id));
        Db.RemoveRange(Db.WishlistItems.Where(i => i.UserProfileId == u.Id));
        Db.RemoveRange(Db.Addresses.Where(i => i.UserProfileId == u.Id));
        Db.RemoveRange(Db.RefreshSessions.Where(i => i.AccountId == id));
        foreach (var h in Db.History.Where(h => h.PerformedById == u.Id))
            h.PerformedById = null;
        Db.Remove(u);
        Db.Remove(a);
        Db.SaveChanges();
        tx.Commit();
        return Done();
    }
}
