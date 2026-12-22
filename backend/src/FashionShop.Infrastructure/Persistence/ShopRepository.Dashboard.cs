using FashionShop.Application;
using FashionShop.Domain;
using Microsoft.EntityFrameworkCore;

namespace FashionShop.Infrastructure;

public sealed partial class ShopRepository
{
    public void UpsertTarget(MonthlyTarget t)
    {
        Db.Update(t);
        if (!Db.Targets.Any(x => x.Id == t.Id)) Db.Entry(t).State = EntityState.Added;
    }

    public List<SoldItemData> SoldItemRows(long[] ids) => (from i in Db.OrderItems
        join v in Db.ProductVariants on i.VariantId equals v.Id
        join p in Db.Products on v.ProductId equals p.Id
        where ids.Contains(i.OrderId)
        select new SoldItemData(i, v, p)).ToList();

    public List<Orders> DashboardOrders() => Db.Orders.AsNoTracking().OrderByDescending(o => o.CreatedAt).ToList();

    public Dictionary<int, MonthlyTarget> Targets() => Db.Targets.ToDictionary(t => t.Id);
}
