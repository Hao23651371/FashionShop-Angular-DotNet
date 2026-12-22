using FashionShop.Domain;

namespace FashionShop.Application;

public partial interface IShopRepository
{
    List<OrderDetailItem> OrderDetailItems(long orderId);
    List<Orders> AdminOrders(string? payment, DateTime? start, DateTime? end);
    string? CustomerEmail(long userId);
    List<Orders> ConfirmableOrders();
}
