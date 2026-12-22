using FashionShop.Domain;

namespace FashionShop.Application;

public partial interface IShopRepository
{
    int ActiveProductStock(long id);
}
