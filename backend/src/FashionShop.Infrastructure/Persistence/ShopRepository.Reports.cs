using FashionShop.Application;
using FashionShop.Domain;
using Microsoft.EntityFrameworkCore;

namespace FashionShop.Infrastructure;

public sealed partial class ShopRepository
{
    public int OutOfStockVariants() => Db.ProductVariants.Count(v => v.Status == "ACTIVE" && v.StockQuantity == 0);

    public int LowStockVariants() => Db.ProductVariants.Count(v => v.Status == "ACTIVE" && v.StockQuantity > 0 && v.StockQuantity <= 5);

    public ILookup<long, OrderItem> ReportOrderItems(long[] ids) => Db.OrderItems.AsNoTracking().Where(i => ids.Contains(i.OrderId)).OrderBy(i => i.Id).ToLookup(i => i.OrderId);

    public List<ReportStockData> ReportStockRows() => (from v in Db.ProductVariants
        join p in Db.Products on v.ProductId equals p.Id
        join c in Db.Categories on p.CategoryId equals c.Id
        where v.Status == "ACTIVE" && v.StockQuantity <= 5
        orderby v.StockQuantity, v.Id
        select new ReportStockData(p.Name, c.Name, v.Color, v.Size, v.StockQuantity)).AsNoTracking().ToList();
}
