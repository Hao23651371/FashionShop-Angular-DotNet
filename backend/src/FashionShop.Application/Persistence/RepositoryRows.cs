using FashionShop.Domain;

namespace FashionShop.Application;

// Dữ liệu đọc từ repository, không phụ thuộc EF Core.
public record CategoryListing(long Id, string Name);
public record ProductStock(Product Product, int Stock);
public record ProductSku(long ProductId, string? Sku);
public record CartLineData(long CartItemId, Product Product, ProductVariant Variant, int Quantity);
public record OrderDetailItem(long Id, long VariantId, long ProductId, string ProductName, string? ImageUrl,
    string Size, string Color, decimal UnitPrice, int Quantity, decimal LineSubtotal);
public record SoldItemData(OrderItem Item, ProductVariant Variant, Product Product);
public record RecentSaleData(Orders Order, OrderItem Item, string FullName);
public record LowStockData(long VariantId, long ProductId, string ProductName, string CategoryName,
    string Size, string Color, string? Sku, int StockQuantity, decimal Price, decimal? SalePrice);
public record InventoryRow(long VariantId, long ProductId, string ProductName, long CategoryId, string CategoryName,
    string? ImageUrl, decimal Price, string? Sku, string Size, string Color, int StockQuantity, string Status)
{
    public string StockLevel => StockQuantity == 0 ? "OUT" : StockQuantity < 5 ? "LOW" : "AVAILABLE";
}
public record ReportStockData(string Name, string Category, string Color, string Size, int StockQuantity);

public record StockRow(long ProductId, string ProductName, string CategoryName, int CurrentStock)
{
    public string BadgeClass => CurrentStock == 0 ? "danger" : "warning";
    public string StatusText => CurrentStock == 0 ? "Hết hàng" : "Sắp hết";
    public string Status => StatusText;
    public string Recommendation => "Kiểm tra nhập hàng";
}
