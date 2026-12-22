using FashionShop.Application;
using FashionShop.Domain;
using Microsoft.EntityFrameworkCore;

namespace FashionShop.Infrastructure;

public sealed partial class ShopRepository
{
    public int ActiveProductStock(long id) => Db.ProductVariants.Where(v => v.ProductId == id && v.Status == "ACTIVE").Sum(v => v.StockQuantity); // dùng LINQ để tính tổng số lượng tồn kho của các biến thể sản phẩm có trạng thái "ACTIVE" cho một sản phẩm cụ thể dựa trên id của sản phẩm đó.
}
