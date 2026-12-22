using FashionShop.Application;
using FashionShop.Domain;
using Microsoft.EntityFrameworkCore;

namespace FashionShop.Infrastructure;

public sealed partial class ShopRepository
{
    public int UserWishlistCount(long userId) => Db.WishlistItems.Count(x => x.UserProfileId == userId);
}
