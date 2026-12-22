using FashionShop.Domain;

namespace FashionShop.Application;

public partial interface IShopRepository
{
    List<Orders> PeriodOrders(DateTime from, DateTime until);
    List<StockRow> Stocks();
}
