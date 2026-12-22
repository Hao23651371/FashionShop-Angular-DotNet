using FashionShop.Domain;
using System.Data;

namespace FashionShop.Application;

// Định nghĩa thao tác dữ liệu, không để DbContext hoặc IQueryable vượt qua ranh giới tầng.
public partial interface IShopRepository
{
    T? Find<T>(object id) where T : class;
    Task<Account?> FindAccount(long id);
    void Add<T>(T entity) where T : class;
    void Remove<T>(T entity) where T : class;
    void SaveChanges();
    IShopTransaction BeginTransaction(IsolationLevel? isolation = null);
    IShopTransaction LockCart(long userId);
    IShopTransaction LockStockReceipt();
    void ClearTracking();
    bool IsConcurrencyConflict(Exception exception);
    bool IsRetryableTransaction(Exception exception);
    Task<bool> DatabaseConnected(CancellationToken token);
    List<ShippingAddress> UserAddresses(long userId);
    List<ShippingAddress> DefaultAddresses(long userId);
    bool HasAddresses(long userId);
    ShippingAddress? NextAddress(long userId, long id);
    int VisibleCartCount(long userId);
    List<Orders> UserOrders(long userId);
    bool UserHasOrders(long userId);
    int UserOrderCount(long userId);
    int ProcessingOrderCount(long userId);
}

public interface IShopTransaction : IDisposable
{
    void Commit();
}
