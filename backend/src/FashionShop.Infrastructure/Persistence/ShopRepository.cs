using FashionShop.Application;
using FashionShop.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using System.Data;

namespace FashionShop.Infrastructure;

// Repository EF Core: nơi thực thi LINQ to Entities, SQL và giao dịch.
public sealed partial class ShopRepository(Shop Db) : IShopRepository
{
    public T? Find<T>(object id) where T : class => Db.Set<T>().Find(id);
    public async Task<Account?> FindAccount(long id) => await Db.Accounts.FindAsync(id);
    public void Add<T>(T entity) where T : class => Db.Add(entity);
    public void Remove<T>(T entity) where T : class => Db.Remove(entity);
    public void SaveChanges() => Db.SaveChanges();
    public void ClearTracking() => Db.ChangeTracker.Clear();

    sealed class Transaction(IDbContextTransaction transaction) : IShopTransaction
    {
        public void Commit() => transaction.Commit();
        public void Dispose() => transaction.Dispose();
    }

    public IShopTransaction BeginTransaction(IsolationLevel? isolation = null) =>
        new Transaction(isolation.HasValue ? Db.Database.BeginTransaction(isolation.Value) : Db.Database.BeginTransaction());

    public IShopTransaction LockCart(long userId) => Lock($"SELECT pg_advisory_xact_lock({-userId})");
    public IShopTransaction LockStockReceipt() => Lock($"SELECT pg_advisory_xact_lock(782139)");

    IShopTransaction Lock(FormattableString sql)
    {
        var tx = BeginTransaction();
        try
        {
            Db.Database.ExecuteSqlInterpolated(sql);
            return tx;
        }
        catch
        {
            tx.Dispose();
            throw;
        }
    }

    public bool IsConcurrencyConflict(Exception exception) => exception is DbUpdateConcurrencyException;
    public bool IsRetryableTransaction(Exception exception) =>
        IsConcurrencyConflict(exception) || exception.GetBaseException() is Npgsql.PostgresException { SqlState: "40001" or "40P01" };

    public async Task<bool> DatabaseConnected(CancellationToken token)
    {
        try
        {
            await Db.Database.ExecuteSqlRawAsync("SELECT 1", token);
            return true;
        }
        catch (Exception e) when (e is Npgsql.NpgsqlException or OperationCanceledException or TimeoutException)
        {
            return false;
        }
    }

    IQueryable<Product> Visible => Db.Products.Where(p => p.Status == "ACTIVE" &&
        Db.Categories.Any(c => c.Id == p.CategoryId && c.Status == "VISIBLE"));
    IQueryable<CartItem> VisibleCart(long userId) => Db.CartItems.Where(i => i.UserProfileId == userId &&
        Db.ProductVariants.Any(v => v.Id == i.VariantId && v.Status == "ACTIVE" && Visible.Any(p => p.Id == v.ProductId)));
    IQueryable<Product> Liked(long userId) =>
        from i in Db.WishlistItems
        join p in Visible on i.ProductId equals p.Id
        where i.UserProfileId == userId
        orderby i.AddedAt descending
        select p;
    IQueryable<ShippingAddress> Addresses(long userId) => Db.Addresses.Where(a => a.UserProfileId == userId)
        .OrderByDescending(a => a.DefaultAddress).ThenByDescending(a => a.Id);
    public List<ShippingAddress> UserAddresses(long userId) => Addresses(userId).ToList();
    public List<ShippingAddress> DefaultAddresses(long userId) => Addresses(userId).Where(x => x.DefaultAddress).ToList();
    public bool HasAddresses(long userId) => Addresses(userId).Any();
    public ShippingAddress? NextAddress(long userId, long id) => Addresses(userId).FirstOrDefault(x => x.Id != id);
    public int VisibleCartCount(long userId) => VisibleCart(userId).Sum(x => x.Quantity);
    public List<Orders> UserOrders(long userId) => Db.Orders.Where(o => o.UserProfileId == userId).OrderByDescending(o => o.Id).ToList();
    public bool UserHasOrders(long userId) => Db.Orders.Any(o => o.UserProfileId == userId);
    public int UserOrderCount(long userId) => Db.Orders.Count(o => o.UserProfileId == userId);
    public int ProcessingOrderCount(long userId) => Db.Orders.Count(o => o.UserProfileId == userId &&
        (o.Status == "PENDING" || o.Status == "CONFIRMED" || o.Status == "SHIPPING" || o.Status == "PROCESSING"));
}
