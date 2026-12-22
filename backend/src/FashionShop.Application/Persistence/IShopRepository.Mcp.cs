using FashionShop.Domain;

namespace FashionShop.Application;

public partial interface IShopRepository
{
    List<LowStockData> LowStock(int threshold);
    List<Orders> OrdersSince(DateTime since);
    List<Product> McpProducts(string status, int? days, DateTime since);
    List<RecentSaleData> RecentSales(DateTime since, string status);
}
