using FashionShop.Domain;

namespace FashionShop.Application;

public interface IChatCatalog // Interface truy xuất dữ liệu sản phẩm
{
    IReadOnlyDictionary<long, string> Names { get; }//danh sách tên danh mục theo id
    Task<List<Product>> Products(long? productId, string gender, CancellationToken token);//danh sách sản phẩm theo id và giới tính
    Task<List<ProductVariant>> Variants(long[] ids, CancellationToken token);//biến thể đang bán, kể cả tạm hết hàng
    Task<List<Coupon>> ActiveCoupons(DateTime now, CancellationToken token);//mã giảm giá còn hiệu lực và điều kiện sử dụng
    Task<List<Product>> Semantic(string query, int limit, CancellationToken token, double maxDistance = 0.6);
}

public interface IChatAdvice //interface tư vấn dựa trên AI
{
    Task<(string? Text, string? Provider)> Advise(string prompt, CancellationToken token);
    // Mỗi đoạn có tên nhà cung cấp để tầng API thiết lập header trước khi trả dữ liệu.
    async Task<bool> StreamAdvice(string prompt, Func<string, string, Task> emit, CancellationToken token)
    {
        var (text, provider) = await Advise(prompt, token);
        if (string.IsNullOrWhiteSpace(text) || provider == null) return false;
        await emit(text, provider);
        return true;
    }
}
