using FashionShop.Domain;

namespace FashionShop.Application;

public partial interface IShopRepository
{
    List<InventoryRow> InventoryRows();
    int ReceiptSequence(string prefix);
    List<StockHistory> StockHistory(long? variantId, string movementType, DateTime? from, DateTime? until);
}
