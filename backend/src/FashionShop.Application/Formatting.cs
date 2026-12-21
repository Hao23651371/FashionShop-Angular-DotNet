using System.Globalization;
using System.Text;

namespace FashionShop.Application;

public static class Formatting
   //class tiện ích dùng chung để định dạng và chuẩn hóa dữ liệu.
{
    public static string Money(decimal n) => n.ToString("N0", CultureInfo.GetCultureInfo("vi-VN")) + " ₫";
    //	Tính tỷ lệ phần trăm, làm tròn 2 chữ số
    public static decimal Ratio(decimal value, decimal total) => total == 0 ? 0 : decimal.Round(value / total * 100, 2);
    //	Chuyển chữ thường, loại bỏ dấu tiếng Việt để hỗ trợ tìm kiếm
    public static string Fold(string s) => string.Concat(s.ToLowerInvariant().Replace('đ', 'd').Normalize(NormalizationForm.FormD).Where(ch => CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark));
}
