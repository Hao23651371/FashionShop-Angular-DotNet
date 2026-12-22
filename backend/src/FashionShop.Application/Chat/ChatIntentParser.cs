using System.Globalization;
using System.Text.RegularExpressions;
using static FashionShop.Application.Formatting;
using static FashionShop.Application.ChatbotContextAnalyzer;

namespace FashionShop.Application;

public sealed record PriceFilter(decimal? Min, decimal? Max, decimal? Target = null)
{
    public bool Matches(decimal price) => Target.HasValue
        ? price <= Target.Value * 1.15m
        : (Min == null || price >= Min) && (Max == null || price <= Max);
    public decimal Distance(decimal price) => Math.Abs(price - (Target ?? Max ?? Min ?? price));
    public string Label => Target.HasValue ? $"tầm {Money(Target.Value)}" : Min.HasValue && Max.HasValue
        ? $"từ {Money(Min.Value)} đến {Money(Max.Value)}" : Max.HasValue ? $"dưới hoặc bằng {Money(Max.Value)}" : $"từ {Money(Min!.Value)}";
}

// Nhận diện intent và các điều kiện lọc. Không chứa SQL hoặc HTTP.
public static class ChatIntentParser
{
    const string Amount = @"\d[\d.,]*(?:\s*(?:trieu|nghin|ngan|tr|k|vnd|dong|d)\b)?";
    public static bool Greeting(string q) => Regex.IsMatch(q, @"^(?:xin chao|chao|hello|hi|alo|helo)(?: shop| ban| ad| admin| bot)?[ !.?~]*$");
    public static bool Coupon(string q) => Has(q, "ma giam", "coupon", "voucher", "code giam gia", "ma khuyen mai", "ma uu dai", "co ma nao", "xin ma", "nhap ma") ||
        Regex.IsMatch(q, @"\b(ma|code)\b") && Has(q, "giam", "sale", "uu dai", "km");
    public static bool Sale(string q) => Has(q, "giam gia", "khuyen mai", "uu dai", "ha gia") || Regex.IsMatch(q, @"\bsale\b");
    public static bool Stock(string q) => Has(q, "size", "kich co", "kich thuoc", "mau sac", "mau gi", "co mau", "con mau", "ton kho", "con hang", "het hang", "so luong", "con bao nhieu", "con khong", "con size");
    public static bool Policy(string q) => Has(q, "doi tra", "doi size", "chinh sach", "phi ship", "phi giao", "freeship", "van chuyen", "giao hang", "dia chi", "hotline", "tong dai", "so dien thoai", "shop o dau");
    public static bool ProductPrice(string q) => Has(q, "gia bao nhieu", "gia nhieu", "bao nhieu tien", "gia cua mau nay", "gia sp nay", "co giam gia khong", "co sale khong", "gia mau nay") || q is "gia" or "gia ban";
    public static bool Description(string q) => Has(q, "chat lieu", "chat vai", "vai gi", "form dang", "form gi", "dang ao", "dang vay", "dang dam", "thong tin san pham", "mo ta");

    public static string Kind(string q)
    {
        if (Sleepwear(q)) return "do ngu";
        if (Has(q, "ao phong", "t-shirt")) return "ao thun";
        if (Has(q, "trench coat", "blazer")) return "ao khoac";
        if (Has(q, "vay dai", "vay da hoi")) return "dam";
        if (q.Contains("dam cuoi")) q = q.Replace("dam cuoi", "");
        return Regex.Match(q, @"\b(ao so mi|so mi|ao thun|ao khoac|ao len|polo|cardigan|vest|dam|chan vay|vay|quan jean|quan tay|quan short|jogger|quan|ao|do tap|giay|balo|tui xach)\b").Value;
    }

    static bool Sleepwear(string text) => Regex.IsMatch(text, @"\b((do|bo|vay|dam|ao|quan|trang phuc) (mac )?ngu|pyjama[s]?|pajama[s]?|pijama[s]?|sleepwear|nightwear)\b");

    public static bool MatchesKind(string text, string kind) => kind switch
    {
        "" => true,
        "do ngu" => Sleepwear(text),
        "ao khoac" => Has(text, "ao khoac", "blazer", "trench", "cardigan"),
        "ao thun" => Has(text, "ao thun", "ao phong", "t-shirt"),
        "dam" or "vay" => Has(text, "dam", "vay"),
        "ao so mi" => text.Contains("so mi"),
        _ => text.Contains(kind)
    };

    public static string Size(string q) => Regex.Match(q, @"\b(xs|s|m|l|xl|xxl|2xl|3xl|freesize)\b").Value.ToUpperInvariant();
    public static string Color(string raw)
    {
        var normalized = Regex.Replace(raw.ToLowerInvariant().Normalize(),
            @"\b(?:thời|thoi)\s+trang\b|\btrang\s+(?:web|chủ|chu|chi tiết|chi tiet)\b", "");
        var color = Fold(Regex.Match(normalized,
            @"\b(xanh navy|xanh rêu|xanh reu|xanh|đen|den|trắng|trang|đỏ|hồng|hong|kem|be|nâu|nau|xám|xam|tím|vàng|vang)\b").Value);
        return color == "" ? Regex.Match(Fold(raw), @"\bmau (tim|do)\b").Groups[1].Value : color;
    }

    public static int RequestedQuantity(string q)
    {
        var m = Regex.Match(q, @"(?<![\d.,])(\d{1,2})\s*(?:cai|chiec|bo|mau|mon|sp|san pham|item|set|ao|quan|dam|vay)\b");
        return m.Success ? int.Parse(m.Groups[1].Value) : 0;
    }

    public static PriceFilter? Price(string q)
    {
        // Không nhầm 52kg, 1m62 hoặc 162cm thành giá tiền.
        q = Regex.Replace(q, @"(?<!\w)\d+[.,]?\d*\s*(?:kg|ky|ki|can|cm)\b|\b1\s*m\s*\d{1,2}\b|\b1[.,]\d{1,2}\s*m\b", " ");
        var range = Regex.Match(q, $@"(?:\b(?:tu|khoang|tam)\s*)?({Amount})\s*(?:den|toi|-)\s*({Amount})");
        if (range.Success && Parse(range.Groups[1].Value) is decimal a && Parse(range.Groups[2].Value) is decimal b && a >= 10000 && b >= 10000)
            return new(Math.Min(a, b), Math.Max(a, b));
        var under = Regex.Match(q, $@"(?:duoi|thap hon|nho hon|<=|<)\s*({Amount})|({Amount})\s*(?:tro xuong|do lai|tro ve)");
        if (under.Success && Parse(under.Groups[1].Success ? under.Groups[1].Value : under.Groups[2].Value) is decimal max && max >= 10000)
            return new(null, max);
        var above = Regex.Match(q, $@"(?:tren|lon hon|cao hon|>=|>)\s*({Amount})|({Amount})\s*(?:tro len|tro di)");
        if (above.Success && Parse(above.Groups[1].Success ? above.Groups[1].Value : above.Groups[2].Value) is decimal min && min >= 10000)
            return new(min, null);
        var exact = Regex.Match(q, @"(?<![\d.,])\d[\d.,]*\s*(?:trieu|nghin|ngan|tr|k|vnd|dong|d)\b|\b\d{1,3}(?:[.,]\d{3})+\b|\b\d{5,9}\b");
        if (exact.Success && Parse(exact.Value) is decimal target && target >= 10000) return new(null, target, target);
        return Has(q, "gia re", "re nhat", "binh dan", "sinh vien", "tiet kiem") ? new(null, 500000) : null;
    }

    static decimal? Parse(string input)
    {
        var m = Regex.Match(input.Trim(), @"^(\d[\d.,]*)\s*(trieu|nghin|ngan|tr|k|vnd|dong|d)?$");
        if (!m.Success) return null;
        var unit = m.Groups[2].Value;
        var value = m.Groups[1].Value;
        decimal multiplier = unit switch { "trieu" or "tr" => 1000000, "k" or "nghin" or "ngan" => 1000, _ => 1 };
        value = multiplier == 1 || Regex.IsMatch(value, @"^\d{1,3}(?:[.,]\d{3})+$") && multiplier == 1000
            ? value.Replace(".", "").Replace(",", "") : value.Replace(',', '.');
        return decimal.TryParse(value, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var n) && n <= 1000000000m / multiplier
            ? n * multiplier : null;
    }
}
