using FashionShop.Application;
using FashionShop.Domain;
using Microsoft.EntityFrameworkCore;

namespace FashionShop.Infrastructure;

public sealed partial class ShopRepository
{
    public List<Orders> PeriodOrders(DateTime from, DateTime until) => Db.Orders.AsNoTracking().Where(o => o.CreatedAt >= from && o.CreatedAt < until).ToList();

    public List<StockRow> Stocks() => (
        from p in Db.Products
        join c in Db.Categories on p.CategoryId equals c.Id
        where p.Status == "ACTIVE"
        select new StockRow(p.Id, p.Name, c.Name, Db.ProductVariants.Where(v => v.ProductId == p.Id && v.Status == "ACTIVE").Sum(v => v.StockQuantity))).ToList();
}
