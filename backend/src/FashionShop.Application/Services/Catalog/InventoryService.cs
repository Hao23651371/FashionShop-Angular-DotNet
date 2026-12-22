using FashionShop.Domain;
using static FashionShop.Application.Formatting;

namespace FashionShop.Application;

public sealed partial class CatalogService
{
    public object Inventory(string? keyword, long? categoryId, string stockStatus = "ALL")
    {
        var rows = Data.InventoryRows();
        return new
        {
            paged = Page(rows.Where(x => (stockStatus == "ALL" || stockStatus == x.StockLevel) && (categoryId == null || categoryId == x.CategoryId) && Fold(x.ProductName + " " + x.Sku + " " + x.Color + " " + x.Size).Contains(Fold(keyword ?? "")))),
            totalVariants = rows.Count,
            inventoryValue = rows.Sum(x => x.Price * x.StockQuantity),
            totalStockQuantity = rows.Sum(x => x.StockQuantity),
            outOfStockCount = rows.Count(x => x.StockQuantity == 0),
            lowStockCount = rows.Count(x => x.StockLevel == "LOW"),
            availableCount = rows.Count(x => x.StockLevel == "AVAILABLE")
        };
    }

    public record Movement(long VariantId, int? Quantity, int? ActualStock, decimal? ImportPrice, string? ItemReason);
    public record Receipt(string? Supplier, string? Reason, Movement[] Items);
    public object Import(Receipt r) => StockReceipt(r, false);
    public object Audit(Receipt r) => StockReceipt(r, true);
    object StockReceipt(Receipt r, bool audit)
    {
        Check(r.Items.Length > 0 && r.Items.All(x => x != null));
        Check(!audit || r.Items.Select(i => i.VariantId).Distinct().Count() == r.Items.Length);
        using var tx = Data.LockStockReceipt();
        var prefix = (audit ? "PKK-" : "PN-") + Now.Local().ToString("yyyyMMdd") + "-";
        var seq = Data.ReceiptSequence(prefix) + 1;
        var code = prefix + seq.ToString("D4");
        int totalDiff = 0, changedItemCount = 0;
        foreach (var i in r.Items)
        {
            Check(audit ? i.ActualStock >= 0 : i.Quantity > 0 && i.ImportPrice is not < 0);
            var v = Get(Data.Find<ProductVariant>(i.VariantId));
            int delta = audit ? i.ActualStock!.Value - v.StockQuantity : i.Quantity!.Value;
            v.StockQuantity = checked(v.StockQuantity + delta);
            v.Version++;
            totalDiff += delta;
            if (delta != 0)
                changedItemCount++;
            Data.Add(new StockHistory { VariantId = v.Id, ReceiptCode = code, Type = audit ? "ADJUSTMENT" : "IMPORT", QuantityChange = delta, StockAfter = v.StockQuantity, Supplier = audit ? null : r.Supplier, ImportPrice = audit ? null : i.ImportPrice, Reason = i.ItemReason ?? r.Reason, PerformedById = Uid, CreatedAt = Now });
        }

        Data.SaveChanges();
        tx.Commit();
        return new { receiptCode = code, auditCode = code, totalDiff, changedItemCount, itemsCount = r.Items.Length, message = "Đã ghi phiếu" };
    }

    IEnumerable<object> HistoryRows(string? keyword, DateOnly? startDate, DateOnly? endDate, string movementType, string performer, long? variantId = null)
    {
        var history = Data.StockHistory(variantId, movementType, startDate == null ? null : Utc(startDate.Value),
            endDate == null ? null : Utc(endDate.Value.AddDays(1)));
        foreach (var h in history)
        {
            var v = Get(Data.Find<ProductVariant>(h.VariantId));
            var p = Get(Data.Find<Product>(v.ProductId));
            var u = h.PerformedById is long id ? Data.Find<UserProfile>(id) : null;
            var a = u == null ? null : Data.Find<Account>(u.AccountId);
            if (performer != "ALL" && (performer == "SYSTEM" ? u != null : u == null || u.Id.ToString() != performer && !Fold(u.FullName + " " + a?.Email).Contains(Fold(performer))))
                continue;
            if (!Fold(p.Name + " " + v.Sku + " " + h.ReceiptCode + " " + v.Color + " " + h.Reason).Contains(Fold(keyword ?? "")))
                continue;
            yield return new
            {
                h.Id,
                h.ReceiptCode,
                h.Type,
                typeText = h.Type,
                h.VariantId,
                productName = p.Name,
                v.Sku,
                v.Size,
                v.Color,
                h.QuantityChange,
                h.StockAfter,
                h.Supplier,
                h.ImportPrice,
                importPriceFormatted = h.ImportPrice?.ToString("N0"),
                h.Reason,
                orderCode = h.OrderId is long oid ? Data.Find<Orders>(oid)?.OrderCode : null,
                performedByName = u?.FullName ?? "Hệ thống tự động",
                performedByEmail = a?.Email,
                performedByRole = a?.Role,
                createdAt = h.CreatedAt.Local()
            };
        }
    }

    public object History(string? keyword, DateOnly? startDate, DateOnly? endDate, string movementType = "ALL", string performer = "ALL") => Page(HistoryRows(keyword, startDate, endDate, movementType, performer));

    public object VariantHistory(long variantId)
    {
        Get(Data.Find<ProductVariant>(variantId));
        return HistoryRows(null, null, null, "ALL", "ALL", variantId).ToList();
    }

    static DateTime Utc(DateOnly date) => date.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc).AddHours(-7);
}
