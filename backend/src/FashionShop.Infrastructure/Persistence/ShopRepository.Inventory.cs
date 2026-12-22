using FashionShop.Application;
using FashionShop.Domain;
using Microsoft.EntityFrameworkCore;

namespace FashionShop.Infrastructure;

public sealed partial class ShopRepository
{
    public List<InventoryRow> InventoryRows() => (from v in Db.ProductVariants
        join p in Db.Products on v.ProductId equals p.Id
        join c in Db.Categories on p.CategoryId equals c.Id
        orderby v.Id descending
        select new InventoryRow(v.Id, v.ProductId, p.Name, p.CategoryId, c.Name, p.ImageUrl, p.Price, v.Sku, v.Size, v.Color, v.StockQuantity, v.Status)).ToList();

    public int ReceiptSequence(string prefix) => Db.History.Where(h => h.ReceiptCode != null && h.ReceiptCode.StartsWith(prefix)).Select(h => h.ReceiptCode).Distinct().Count();

    public List<StockHistory> StockHistory(long? variantId, string movementType, DateTime? from, DateTime? until)
    {
        var query = Db.History.AsQueryable();
        if (variantId != null) query = query.Where(h => h.VariantId == variantId);
        if (movementType == "IMPORT_AND_AUDIT") query = query.Where(h => h.Type == "IMPORT" || h.Type == "ADJUSTMENT");
        else if (movementType != "ALL") query = query.Where(h => h.Type == movementType);
        if (from != null) query = query.Where(h => h.CreatedAt >= from);
        if (until != null) query = query.Where(h => h.CreatedAt < until);
        return query.OrderByDescending(x => x.CreatedAt).ToList();
    }
}
