using FashionShop.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace FashionShop.Infrastructure;

public sealed class DatabaseInitializer(Shop db, IConfiguration config)  //là class dùng để khởi tạo cơ sở dữ liệu khi Backend khởi động
{
    public async Task Initialize() // Khởi tạo cơ sở dữ liệu
    {
        await db.Database.EnsureCreatedAsync();
        if (config["Bootstrap:Email"] is { Length: > 0 } email && config["Bootstrap:Password"] is { Length: >= 12 } password && !db.Accounts.Any()) //câu truy vấn ở đây db.
        {
            using var tx = db.Database.BeginTransaction();
            var admin = new Account
            {
                Email = email.Trim().ToLowerInvariant(),
                Password = BCrypt.Net.BCrypt.HashPassword(password),
                Role = "ADMIN",
                Status = "ACTIVE",
                EmailVerified = true,
                CreatedAt = DateTime.UtcNow
            };
            db.Add(admin);
            db.SaveChanges();
            db.Add(new UserProfile { AccountId = admin.Id, FullName = "Admin" });
            db.SaveChanges();
            tx.Commit();
        }
    }
}
