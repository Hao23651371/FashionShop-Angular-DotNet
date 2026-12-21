using FashionShop.Domain;

namespace FashionShop.Application;

public interface IOrderNotifier //interface gửi thông báo về đơn hàng
{
    Task Notify(Orders order, string type = "ORDER_STATUS_UPDATED");
}
