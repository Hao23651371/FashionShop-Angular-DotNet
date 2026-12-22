using FashionShop.Application;
using FashionShop.Domain;
using Microsoft.EntityFrameworkCore;

namespace FashionShop.Infrastructure;

public sealed partial class ShopRepository
{
    public List<Account> AllAccounts() => Db.Accounts.OrderBy(a => a.Id).ToList();

    public bool ActiveAdmin(long accountId) => Db.Accounts.Any(a => a.Id == accountId && a.Role == "ADMIN" && a.Status == "ACTIVE");

    public bool OtherActiveAdmin(long id) => Db.Accounts.Any(x => x.Role == "ADMIN" && x.Status == "ACTIVE" && x.Id != id);

    public List<RefreshSession> AccountSessions(long id) => Db.RefreshSessions.Where(s => s.AccountId == id).ToList();

    public bool UserHasOpenOrders(long uid) => Db.Orders.Any(o => o.UserProfileId == uid && o.Status != "CANCELLED" && o.Status != "COMPLETED");

    public void RemoveUserDependents(long userId, long accountId)
    {
        Db.RemoveRange(Db.CartItems.Where(i => i.UserProfileId == userId));
        Db.RemoveRange(Db.WishlistItems.Where(i => i.UserProfileId == userId));
        Db.RemoveRange(Db.Addresses.Where(i => i.UserProfileId == userId));
        Db.RemoveRange(Db.RefreshSessions.Where(i => i.AccountId == accountId));
    }

    public List<StockHistory> HistoryByUser(long userId) => Db.History.Where(h => h.PerformedById == userId).ToList();
}
