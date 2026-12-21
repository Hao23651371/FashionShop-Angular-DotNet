[ApiController, Route("api/v1")]
public abstract class ShopController(Shop db) : ControllerBase
{
    protected Shop Db => db;
    protected long Uid => long.Parse(User.FindFirst("profileId")?.Value ?? "0");
    protected long Aid => long.Parse(User.FindFirst("sub")?.Value ?? "0");
    protected static DateTime Now => DateTime.UtcNow;

    protected static T Get<T>(T? value)
        where T : class => value ?? throw new Fault(404, "Không tìm thấy dữ liệu");
    protected static void Check(bool ok, string message = "Dữ liệu chưa hợp lệ", int status = 400)
    {
        if (!ok)
            throw new Fault(status, message);
    }

    protected object Page<T>(IEnumerable<T> rows, int size = 10)
    {
        var page = int.TryParse(Request.Query["page"], out var p) ? Math.Max(1, p) : 1;
        var pageSize = int.TryParse(Request.Query["pageSize"], out var n) ? Math.Clamp(n, 1, 50) : size;
        var list = rows.ToList();
        return new
        {
            items = list.Skip((int)Math.Min(int.MaxValue, (page - 1L) * pageSize)).Take(pageSize),
            page,
            pageSize,
            totalItems = list.Count,
            totalPages = (list.Count + pageSize - 1) / pageSize
        };
    }

    protected IQueryable<Product> Visible => Db.Products.Where(p => p.Status == "ACTIVE" && Db.Categories.Any(c => c.Id == p.CategoryId && c.Status == "VISIBLE"));
    // Dùng cùng điều kiện cho số đếm, giỏ hàng và thanh toán. Vẫn hiển thị món tạm hết hàng.
    protected IQueryable<CartItem> VisibleCart => Db.CartItems.Where(i => i.UserProfileId == Uid &&
        Db.ProductVariants.Any(v => v.Id == i.VariantId && v.Status == "ACTIVE" &&
            Visible.Any(p => p.Id == v.ProductId)));
    protected IQueryable<ShippingAddress> Addresses => Db.Addresses.Where(a => a.UserProfileId == Uid).OrderByDescending(a => a.DefaultAddress).ThenByDescending(a => a.Id);

    protected static object Done(string message = "Thành công") => new
    {
        success = true,
        message
    };
}
