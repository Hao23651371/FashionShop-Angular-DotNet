using FashionShop.Application;
using FashionShop.Domain;
using Microsoft.EntityFrameworkCore;

namespace FashionShop.Infrastructure;

public sealed partial class ShopRepository
{
    public List<LowStockData> LowStock(int threshold) => (from v in Db.ProductVariants // lấy tất cả các biến thể sản phẩm từ cơ sở dữ liệu
                                                          join p in Db.Products on v.ProductId equals p.Id
        join c in Db.Categories on p.CategoryId equals c.Id
        where v.Status == "ACTIVE" && p.Status == "ACTIVE" && v.StockQuantity <= threshold
        orderby v.StockQuantity, v.Id
        select new LowStockData(v.Id, v.ProductId, p.Name, c.Name, v.Size, v.Color, v.Sku, v.StockQuantity, p.Price, p.SalePrice)).Take(100).ToList();

    public List<Orders> OrdersSince(DateTime since) => Db.Orders.Where(o => o.CreatedAt >= since).ToList();  // lấy tất cả các đơn hàng từ cơ sở dữ liệu có ngày tạo lớn hơn hoặc bằng giá trị "since" được truyền vào và trả về danh sách các đơn hàng đó.

    public List<Product> McpProducts(string status, int? days, DateTime since) => Db.Products.Where(p => (status == "ALL" || p.Status == status) && (days == null || p.CreatedAt >= since)).OrderByDescending(p => p.CreatedAt).ThenByDescending(p => p.Id).ToList(); // lấy tất cả các sản phẩm từ cơ sở dữ liệu có trạng thái bằng giá trị "status" được truyền vào (hoặc tất cả các sản phẩm nếu giá trị "status" là "ALL") và có ngày tạo lớn hơn hoặc bằng giá trị "since" được tính toán dựa trên số ngày "days" được truyền vào (nếu có). Các sản phẩm được sắp xếp theo ngày tạo giảm dần và sau đó theo id giảm dần, và trả về danh sách các sản phẩm đó.

    public List<RecentSaleData> RecentSales(DateTime since, string status) => (from o in Db.Orders // lấy tất cả các đơn hàng từ cơ sở dữ liệu
                                                                               join i in Db.OrderItems on o.Id equals i.OrderId
        join u in Db.UserProfiles on o.UserProfileId equals u.Id
        where o.CreatedAt >= since && (status == "ALL" || (status == "EXCLUDE_CANCELLED" ? o.Status != "CANCELLED" : o.Status == status))
        orderby o.CreatedAt descending
        select new RecentSaleData(o, i, u.FullName)).ToList();
}
