using FashionShop.Domain;

namespace FashionShop.Application;

public partial interface IShopRepository
{
    int OutOfStockVariants();
    int LowStockVariants();
    ILookup<long, OrderItem> ReportOrderItems(long[] ids);
    List<ReportStockData> ReportStockRows();
}
