using FashionShop.Domain;

namespace FashionShop.Application;
//Xử lý các trường hợp ngoại lệ
public class Fault(int status, string message, Dictionary<string, string[]>? errors = null) : Exception(message)
{
    public int Status => status;
    public Dictionary<string, string[]>? Errors => errors;
}

// các quy tắc nghiệp vụ 
public static class Rules
{//Tính giá bán hiện tại
    public static decimal Current(this Product p) => p.SalePrice is> 0 && p.SalePrice < p.Price ? p.SalePrice.Value : p.Price;
    //Tính phần trăm giảm giá
    public static int Percent(this Product p) => p.Price <= 0 ? 0 : Math.Min(99, (int)Math.Round(100 * (p.Price - p.Current()) / p.Price, MidpointRounding.AwayFromZero));
    public static DateTime Local(this DateTime utc) => DateTime.SpecifyKind(utc.AddHours(7), DateTimeKind.Unspecified);//Chuyển giờ UTC sang giờ Việt Nam
    //Tính số tiền giảm từ voucher
    public static decimal Discount(this Coupon c, decimal subtotal, decimal shipping) => Math.Min(subtotal + shipping, c.DiscountType switch
    {
        "FREESHIP" => c.DiscountValue <= 0 ? shipping : Math.Min(shipping, c.DiscountValue),
        "FIXED_AMOUNT" => Math.Min(subtotal, c.DiscountValue),
        _ => Math.Min(c.MaxDiscount ?? subtotal, Math.Round(subtotal * c.DiscountValue / 100, MidpointRounding.AwayFromZero))});
    public static decimal CalculateShippingFee(decimal subtotal) => subtotal >= 1000000 ? 0 : 30000;
    public static string Phone(string value) => System.Text.RegularExpressions.Regex.Replace(value, @"[\s.-]", "");
}
