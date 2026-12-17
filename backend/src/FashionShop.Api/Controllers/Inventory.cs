using Microsoft.AspNetCore.Authorization;

public sealed partial class CatalogController
{
    [HttpGet("admin/inventory"), Authorize(Roles = Staff)]
    public object Inventory(string? keyword, long? categoryId, string stockStatus = "ALL")
    {
        var rows = (
            from v in Db.ProductVariants
            join p in Db.Products on v.ProductId equals p.Id
            join c in Db.Categories on p.CategoryId equals c.Id
            orderby v.Id descending
            select new
            {
                variantId = v.Id,
                v.ProductId,
                productName = p.Name,
                p.CategoryId,
                categoryName = c.Name,
                p.ImageUrl,
                p.Price,
                v.Sku,
                v.Size,
                v.Color,
                v.StockQuantity,
                stockLevel = Level(v.StockQuantity),
                v.Status
            }

        ).ToList();
        return new
        {
            paged = Page(rows.Where(x => (stockStatus == "ALL" || stockStatus == x.stockLevel) && (categoryId == null || categoryId == x.CategoryId) && Fold(x.productName + " " + x.Sku + " " + x.Color + " " + x.Size).Contains(Fold(keyword ?? "")))),
            totalVariants = rows.Count,
            inventoryValue = rows.Sum(x => x.Price * x.StockQuantity),
            totalStockQuantity = rows.Sum(x => x.StockQuantity),
            outOfStockCount = rows.Count(x => x.StockQuantity == 0),
            lowStockCount = rows.Count(x => x.stockLevel == "LOW"),
            availableCount = rows.Count(x => x.stockLevel == "AVAILABLE")
        };
    }

    public record Movement(long VariantId, int? Quantity, int? ActualStock, decimal? ImportPrice, string? ItemReason);
    public record Receipt(string? Supplier, string? Reason, Movement[] Items);
    [HttpPost("admin/inventory/import"), Authorize(Roles = Staff)]
    public object Import(Receipt r) => StockReceipt(r, false);
    [HttpPost("admin/inventory/audit"), Authorize(Roles = Staff)]
    public object Audit(Receipt r) => StockReceipt(r, true);
    object StockReceipt(Receipt r, bool audit)
    {
        Check(r.Items.Length > 0 && r.Items.All(x => x != null));
        Check(!audit || r.Items.Select(i => i.VariantId).Distinct().Count() == r.Items.Length);
        using var tx = Db.Database.BeginTransaction();
        Db.Database.ExecuteSqlRaw("SELECT pg_advisory_xact_lock(782139)");
        var prefix = (audit ? "PKK-" : "PN-") + Now.Local().ToString("yyyyMMdd") + "-";
        var seq = Db.History.Where(h => h.ReceiptCode != null && h.ReceiptCode.StartsWith(prefix)).Select(h => h.ReceiptCode).Distinct().Count() + 1;
        var code = prefix + seq.ToString("D4");
        int totalDiff = 0, changedItemCount = 0;
        foreach (var i in r.Items)
        {
            Check(audit ? i.ActualStock >= 0 : i.Quantity > 0 && i.ImportPrice is not < 0);
            var v = Get(Db.ProductVariants.Find(i.VariantId));
            int delta = audit ? i.ActualStock!.Value - v.StockQuantity : i.Quantity!.Value;
            v.StockQuantity = checked(v.StockQuantity + delta);
            v.Version++;
            totalDiff += delta;
            if (delta != 0)
                changedItemCount++;
            Db.History.Add(new() { VariantId = v.Id, ReceiptCode = code, Type = audit ? "ADJUSTMENT" : "IMPORT", QuantityChange = delta, StockAfter = v.StockQuantity, Supplier = audit ? null : r.Supplier, ImportPrice = audit ? null : i.ImportPrice, Reason = i.ItemReason ?? r.Reason, PerformedById = Uid, CreatedAt = Now });
        }

        Db.SaveChanges();
        tx.Commit();
        return StatusCode(201, new { receiptCode = code, auditCode = code, totalDiff, changedItemCount, itemsCount = r.Items.Length, message = "Đã ghi phiếu" });
    }

    IEnumerable<object> HistoryRows(string? keyword, DateOnly? startDate, DateOnly? endDate, string movementType, string performer, long? variantId = null)
    {
        var query = Db.History.AsQueryable();
        if (variantId != null)
            query = query.Where(h => h.VariantId == variantId);
        if (movementType == "IMPORT_AND_AUDIT")
            query = query.Where(h => h.Type == "IMPORT" || h.Type == "ADJUSTMENT");
        else if (movementType != "ALL")
            query = query.Where(h => h.Type == movementType);
        if (startDate != null)
        {
            var from = Utc(startDate.Value);
            query = query.Where(h => h.CreatedAt >= from);
        }

        if (endDate != null)
        {
            var until = Utc(endDate.Value.AddDays(1));
            query = query.Where(h => h.CreatedAt < until);
        }

        foreach (var h in query.OrderByDescending(x => x.CreatedAt).ToList())
        {
            var v = Get(Db.ProductVariants.Find(h.VariantId));
            var p = Get(Db.Products.Find(v.ProductId));
            var u = h.PerformedById is long id ? Db.UserProfiles.Find(id) : null;
            var a = u == null ? null : Db.Accounts.Find(u.AccountId);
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
                orderCode = h.OrderId is long oid ? Db.Orders.Find(oid)?.OrderCode : null,
                performedByName = u?.FullName ?? "Hệ thống tự động",
                performedByEmail = a?.Email,
                performedByRole = a?.Role,
                createdAt = h.CreatedAt.Local()
            };
        }
    }

    [Authorize(Roles = Staff), HttpGet("admin/inventory/history")]
    public object History(string? keyword, DateOnly? startDate, DateOnly? endDate, string movementType = "ALL", string performer = "ALL") => Page(HistoryRows(keyword, startDate, endDate, movementType, performer));
    [Authorize(Roles = Staff), HttpGet("admin/inventory/variants/{variantId}/history")]
    public object VariantHistory(long variantId)
    {
        Get(Db.ProductVariants.Find(variantId));
        return HistoryRows(null, null, null, "ALL", "ALL", variantId).ToList();
    }

    static DateTime Utc(DateOnly date) => date.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc).AddHours(-7);
}
