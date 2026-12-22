using FashionShop.Domain;

namespace FashionShop.Application;

public partial interface IShopRepository
{
    List<Account> AllAccounts();
    bool ActiveAdmin(long accountId);
    bool OtherActiveAdmin(long id);
    List<RefreshSession> AccountSessions(long id);
    bool UserHasOpenOrders(long uid);
    void RemoveUserDependents(long userId, long accountId);
    List<StockHistory> HistoryByUser(long userId);
}
