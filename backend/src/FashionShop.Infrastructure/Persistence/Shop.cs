using FashionShop.Domain;
using Microsoft.EntityFrameworkCore;

namespace FashionShop.Infrastructure;
public class Shop(DbContextOptions<Shop> options) : DbContext(options)
// DbContext quản lý kết nối, ánh xạ Entity và cấu hình cơ sở dữ liệu bằng EF Core.
{
    public DbSet<MonthlyTarget> Targets => Set<MonthlyTarget>(); // DbSet đại diện cho một tập hợp các thực thể trong cơ sở dữ liệu, cho phép truy vấn và thao tác dữ liệu.
    public DbSet<Account> Accounts => Set<Account>();
    public DbSet<UserProfile> UserProfiles => Set<UserProfile>();
    public DbSet<ShippingAddress> Addresses => Set<ShippingAddress>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<ProductImage> ProductImages => Set<ProductImage>();
    public DbSet<ProductVariant> ProductVariants => Set<ProductVariant>();
    public DbSet<Coupon> Coupons => Set<Coupon>();
    public DbSet<Orders> Orders => Set<Orders>();
    public DbSet<OrderItem> OrderItems => Set<OrderItem>();
    public DbSet<StockHistory> History => Set<StockHistory>();
    public DbSet<CartItem> CartItems => Set<CartItem>();
    public DbSet<WishlistItem> WishlistItems => Set<WishlistItem>();
    public DbSet<RefreshSession> RefreshSessions => Set<RefreshSession>();

    protected override void OnModelCreating(ModelBuilder m) // cấu hình các thực thể và quan hệ giữa chúng trong cơ sở dữ liệu
    {
        m.Entity<MonthlyTarget>().Property(x => x.Id).ValueGeneratedNever();
        m.Entity<ProductVariant>().Property(x => x.Version).IsConcurrencyToken();
        m.Entity<Account>().Property(x => x.VerificationCode).IsConcurrencyToken();
        m.Entity<UserProfile>().HasOne<Account>().WithOne().HasForeignKey<UserProfile>(x => x.AccountId);
        m.Entity<RefreshSession>().HasOne<Account>().WithMany().HasForeignKey(x => x.AccountId);
        m.Entity<ShippingAddress>().HasOne<UserProfile>().WithMany().HasForeignKey(x => x.UserProfileId);
        m.Entity<CartItem>().HasOne<UserProfile>().WithMany().HasForeignKey(x => x.UserProfileId);
        m.Entity<WishlistItem>().HasOne<UserProfile>().WithMany().HasForeignKey(x => x.UserProfileId);
        m.Entity<WishlistItem>().HasOne<Product>().WithMany().HasForeignKey(x => x.ProductId);
        m.Entity<CartItem>().HasOne<ProductVariant>().WithMany().HasForeignKey(x => x.VariantId);
        m.Entity<Product>().HasOne<Category>().WithMany().HasForeignKey(x => x.CategoryId).OnDelete(DeleteBehavior.Restrict);
        m.Entity<ProductVariant>().HasOne<Product>().WithMany().HasForeignKey(x => x.ProductId);
        m.Entity<ProductImage>().HasOne<Product>().WithMany().HasForeignKey(x => x.ProductId);
        m.Entity<Coupon>().HasOne<Category>().WithMany().HasForeignKey(x => x.ApplicableCategoryId);
        m.Entity<Orders>().HasOne<UserProfile>().WithMany().HasForeignKey(x => x.UserProfileId).OnDelete(DeleteBehavior.Restrict);
        m.Entity<Orders>().HasOne<Coupon>().WithMany().HasForeignKey(x => x.CouponId);
        m.Entity<OrderItem>().HasOne<Orders>().WithMany().HasForeignKey(x => x.OrderId);
        m.Entity<OrderItem>().HasOne<ProductVariant>().WithMany().HasForeignKey(x => x.VariantId).OnDelete(DeleteBehavior.Restrict);
        m.Entity<StockHistory>().HasOne<ProductVariant>().WithMany().HasForeignKey(x => x.VariantId);
        m.Entity<StockHistory>().HasOne<Orders>().WithMany().HasForeignKey(x => x.OrderId);
        m.Entity<StockHistory>().HasOne<UserProfile>().WithMany().HasForeignKey(x => x.PerformedById);
        m.Entity<Account>().HasIndex(x => x.Email).IsUnique();
        m.Entity<UserProfile>().HasIndex(x => x.AccountId).IsUnique();
        m.Entity<UserProfile>().HasIndex(x => x.PhoneNumber).IsUnique();
        m.Entity<RefreshSession>().HasIndex(x => x.Hash).IsUnique();
        m.Entity<RefreshSession>().Property(x => x.Revoked).IsConcurrencyToken();
        m.Entity<Category>().HasIndex(x => x.Name).IsUnique();
        m.Entity<ProductVariant>().HasIndex(x => x.Sku).IsUnique();
        m.Entity<ProductVariant>().HasIndex(x => new { x.ProductId, x.Size, x.Color }).IsUnique();
        m.Entity<CartItem>().HasIndex(x => new { x.UserProfileId, x.VariantId }).IsUnique();
        m.Entity<WishlistItem>().HasIndex(x => new { x.UserProfileId, x.ProductId }).IsUnique();
        m.Entity<Coupon>().HasIndex(x => x.Code).IsUnique();
        m.Entity<Orders>().HasIndex(x => new { x.UserProfileId, x.IdempotencyKey }).IsUnique();
        m.Entity<Orders>().HasIndex(x => x.OrderCode).IsUnique();
        m.Entity<Orders>().Property(x => x.Status).IsConcurrencyToken();
        m.Entity<Orders>().Property(x => x.PaymentStatus).IsConcurrencyToken();
        m.Entity<ProductVariant>().Property(x => x.StockQuantity).IsConcurrencyToken();
        m.Entity<Coupon>().Property(x => x.UsedCount).IsConcurrencyToken();
        foreach (var entity in m.Model.GetEntityTypes())
        {
            entity.SetTableName(System.Text.Json.JsonNamingPolicy.SnakeCaseLower.ConvertName(entity.ClrType.Name));
            foreach (var p in entity.GetProperties())
            {
                p.SetColumnName(System.Text.Json.JsonNamingPolicy.SnakeCaseLower.ConvertName(p.Name));
                if ((Nullable.GetUnderlyingType(p.ClrType) ?? p.ClrType) == typeof(decimal))
                    p.SetColumnType("numeric(15,2)");
            }
        }
    }
}
