using FashionShop.Application;
using FashionShop.Domain;
using Microsoft.EntityFrameworkCore;

namespace FashionShop.Infrastructure;

public sealed partial class ShopRepository
{
    public List<OrderDetailItem> OrderDetailItems(long orderId) => (from i in Db.OrderItems
        join v in Db.ProductVariants on i.VariantId equals v.Id
        join p in Db.Products on v.ProductId equals p.Id
        where i.OrderId == orderId
        select new OrderDetailItem(i.Id, i.VariantId, p.Id, i.ProductName, p.ImageUrl, i.Size, i.Color, i.UnitPrice, i.Quantity, i.UnitPrice * i.Quantity)).ToList();

    public List<Orders> AdminOrders(string? payment, DateTime? start, DateTime? end)
    {
        var query = Db.Orders.AsQueryable();
        if (!string.IsNullOrWhiteSpace(payment) && payment != "ALL")
            query = query.Where(o => o.PaymentMethod == payment);
        if (start.HasValue) query = query.Where(o => o.CreatedAt >= start);
        if (end.HasValue) query = query.Where(o => o.CreatedAt < end);
        return query.OrderByDescending(o => o.Id).ToList();
    }

    public string? CustomerEmail(long userId) => (
            from u in Db.UserProfiles
            join a in Db.Accounts on u.AccountId equals a.Id
            where u.Id == userId
            select a.Email).FirstOrDefault();

    public List<Orders> ConfirmableOrders() => Db.Orders.Where(o => o.Status == "PENDING" &&
            (o.PaymentMethod != "E_WALLET" || o.PaymentStatus == "PAID")).ToList();
}
