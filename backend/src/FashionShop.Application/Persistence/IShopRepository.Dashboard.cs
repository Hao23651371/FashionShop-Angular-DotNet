using FashionShop.Domain;

namespace FashionShop.Application;

public partial interface IShopRepository
{
    void UpsertTarget(MonthlyTarget t);
    List<SoldItemData> SoldItemRows(long[] ids);
    List<Orders> DashboardOrders();
    Dictionary<int, MonthlyTarget> Targets();
}
