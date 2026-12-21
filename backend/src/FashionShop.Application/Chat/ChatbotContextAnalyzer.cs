using System.Text.RegularExpressions;
using FashionShop.Domain;
using static FashionShop.Application.Formatting;

namespace FashionShop.Application;

public enum FitPreference { Regular, Slim, Relaxed } // Regular: vừa vặn, Slim: ôm, Relaxed: rộng thoải mái
public enum BodyShape { None, Petite, Curvy, SlimTall }
public enum FashionContext { None, Office, PartyDate, BeachTravel, SchoolDaily, SportGym, ColdWeather, Gift, StylingMatch, BodyFlatter, Hiking }
public enum StylingTarget { Any, Top, Bottom, Outerwear }

public sealed record SizeAdvice(string PrimarySize, string[] RecommendedSizes, string Explanation,
    bool MissingWeight, bool MissingHeight, bool MissingGender)
{
    public string SizeListText => string.Join(", ", RecommendedSizes);
}

public sealed record AnalyzedContext(int? HeightCm, int? WeightKg, string? Gender, FitPreference Fit,
    BodyShape Shape, FashionContext Fashion, StylingTarget Styling, SizeAdvice? Size,
    bool BodyMentionedInCurrentTurn, bool ContextMentionedInCurrentTurn, bool FollowUpTurn)
{
    public bool HasBodyMeasurement => HeightCm != null || WeightKg != null;
}

// Phân tích ngữ cảnh, số đo, sở thích và xếp hạng thời trang; không truy cập database.
public sealed class ChatbotContextAnalyzer
{
    static readonly string[] Sizes = ["S", "M", "L", "XL", "XXL"];
    public static bool Has(string text, params string[] words) => words.Any(text.Contains);
    static bool Word(string q, string pattern) => Regex.IsMatch(q, @"\b(?:" + pattern + @")\b");
    public static string FormatHeight(int cm) => cm >= 200 ? $"{cm}cm" : $"1m{cm - 100:00}";

    public AnalyzedContext Analyze(string message, IReadOnlyList<Turn>? history)
    {
        var q = Fold(message);
        var height = ExtractHeight(q);
        var weight = ExtractWeight(q);
        var gender = ExtractGender(message, q);
        var currentGender = gender;
        var fit = ExtractFit(q);
        var shape = ExtractShape(q);
        var fashion = ExtractFashion(q, shape);
        var styling = fashion == FashionContext.StylingMatch ? ExtractStyling(q) : StylingTarget.Any;
        var bodyNow = height != null || weight != null || shape != BodyShape.None ||
            Has(q, "mac size gi", "size nao vua", "chon size", "tu van size", "vua size nao", "mac vua khong", "vua khong");
        var fashionNow = fashion != FashionContext.None;
        var follow = false;
        var followUp = bodyNow || q.Length <= 35 || Has(q, "mau nao khac", "con mau nao", "re hon", "mau tren", "cai tren", "tu van them", "mau nay");
        // Lượt mới nhất có ưu tiên cao nhất; chỉ dùng lịch sử do khách cung cấp.
        foreach (var turn in (history ?? []).Reverse().Where(t => t != null && string.Equals(t.Role, "user", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(t.Content)))
        {
            var prev = Fold(turn.Content);
            if (height == null && ExtractHeight(prev) is int h) { height = h; follow = true; }
            if (weight == null && ExtractWeight(prev) is int w) { weight = w; follow = true; }
            if (gender == null && ExtractGender(turn.Content, prev) is string g) { gender = g; follow = true; }
            if (fit == FitPreference.Regular) fit = ExtractFit(prev);
            if (shape == BodyShape.None) shape = ExtractShape(prev);
            if (fashion == FashionContext.None && followUp)
            {
                fashion = ExtractFashion(prev, shape);
                if (fashion != FashionContext.None) follow = true;
                if (fashion == FashionContext.StylingMatch) styling = ExtractStyling(prev);
            }
        }
        return new(height, weight, gender, fit, shape, fashion, styling,
            RecommendSize(height, weight, gender, fit, shape),
            bodyNow || (currentGender != null && (height != null || weight != null)), fashionNow, follow);
    }

    public static int? ExtractHeight(string q)
    {
        foreach (var pattern in new[] { @"(?<![\d.,])1\s*m\s*(\d{1,2})(?!\d)", @"(?<![\d.,])1[.,](\d{1,2})\s*m\b",
            @"(?<![\d.,])(1\d{2}|20\d|210)\s*cm\b", @"\b(?:cao|chieu cao)\s*(?:khoang|tam)?\s*(1\d{2}|20\d|210)\b" })
        {
            var m = Regex.Match(q, pattern);
            if (!m.Success) continue;
            var raw = m.Groups[1].Value;
            var n = int.Parse(raw);
            if (raw.Length < 3) n = 100 + (raw.Length == 1 ? n * 10 : n);
            return n is >= 130 and <= 210 ? n : null;
        }
        return null;
    }

    public static int? ExtractWeight(string q) //Trích xuất cân nặng từ thông tin người dùng nhập vào
    {
        var m = Regex.Match(q, @"(?<![\d.,])(\d{2,3})(?:[.,]\d+)?\s*(?:kg|ky|ki|can)\b|\b(?:nang|can nang)\s*(?:khoang|tam)?\s*(\d{2,3})(?:[.,]\d+)?\b");
        if (!m.Success) return null;
        var n = int.Parse(m.Groups[1].Success ? m.Groups[1].Value : m.Groups[2].Value);
        return n is >= 30 and <= 150 ? n : null;
    }

    public static string? ExtractGender(string raw, string q) // Trích xuất giới tính từ thông tin người dùng nhập vào
    {
        if (Has(q, "unisex", "nam nu", "ca nam va nu", "cap doi")) return null;
        var clean = Fold(Regex.Replace(raw.ToLowerInvariant(), @"\b(?:nấm|năm|nằm)\b", " "));
        clean = Regex.Replace(clean, @"\bnam\s+(?:lun|nay|ngoai|moi|sau|truoc|muoi|tram|nghin|ngan|tuoi|thang|ngay)\b", " ");
        var female = Word(q, "nu") || Has(q, "con gai", "ban gai", "phu nu", "chi em", "nguoi yeu nu") ||
            Regex.IsMatch(q, @"\b(?:tang|cho)\s+(?:me|vo)\b");
        var male = Word(clean, "nam") || Has(q, "con trai", "ban trai", "dan ong", "anh em") ||
            Regex.IsMatch(q, @"\b(?:tang|cho)\s+(?:bo|ba|chong)\b");
        if (female != male) return female ? "FEMALE" : "MALE";
        return !male && (Word(q, "dam|vay") || q.Contains("chan vay")) && !Has(q, "dam cuoi", "vay tien") ? "FEMALE" : null;
    }

    static FitPreference ExtractFit(string q) => // Trích xuất sở thích form dáng từ thông tin người dùng nhập vào
        Has(q, "oversize", "form rong", "rong rai", "thoai mai", "mac rong", "thung", "relaxed") ? FitPreference.Relaxed :
        Has(q, "mac om", "form om", "om body", "gon dang", "slim") ? FitPreference.Slim : FitPreference.Regular;
    static BodyShape ExtractShape(string q) =>
        Has(q, "beo", "map", "mum mim", "tron tria", "che bung", "bung to", "bap tay to", "dui to", "big size") ? BodyShape.Curvy :
        Has(q, "nam lun", "thap", "nho con", "hack dang", "hack chieu cao", "keo dai chan") ? BodyShape.Petite :
        Has(q, "gay", "om yeu", "manh khanh", "cao gay", "co huong") ? BodyShape.SlimTall : BodyShape.None;

    static FashionContext ExtractFashion(string q, BodyShape shape) // Trích xuất bối cảnh thời trang từ thông tin người dùng nhập vào
    {
        if (Has(q, "phoi do", "phoi voi", "phoi cung", "mac voi", "mac cung", "mix do", "ket hop voi", "phoi sao", "phoi ao", "phoi quan", "phoi chan vay", "phoi khoac", "phoi blazer")) return FashionContext.StylingMatch;
        if (Has(q, "tang qua", "mua tang", "qua sinh nhat", "sinh nhat", "valentine", "8/3", "20/10")) return FashionContext.Gift;
        if (Has(q, "di nui", "leo nui", "trekking", "da ngoai", "di rung", "hiking")) return FashionContext.Hiking;
        if (Has(q, "tap gym", "the thao", "chay bo", "yoga", "cau long", "tap luyen", "van dong")) return FashionContext.SportGym;
        if (Has(q, "di tiec", "dam cuoi", "an cuoi", "hen ho", "da hoi", "su kien", "sang trong", "tiec toi", "di bar")) return FashionContext.PartyDate;
        if (Has(q, "cong so", "di lam", "van phong", "phong van", "gap doi tac", "lich su")) return FashionContext.Office;
        if (Has(q, "troi lanh", "mua dong", "da lat", "sapa", "giu am", "se lanh", "mua gio")) return FashionContext.ColdWeather;
        if (Has(q, "di bien", "du lich", "mua he", "dao pho", "di choi", "cafe", "ca phe", "picnic", "cuoi tuan")) return FashionContext.BeachTravel;
        if (Has(q, "di hoc", "hang ngay", "nang dong", "streetwear", "ca tinh", "tre trung")) return FashionContext.SchoolDaily;
        return shape != BodyShape.None ? FashionContext.BodyFlatter : FashionContext.None;
    }

    static StylingTarget ExtractStyling(string q)
    {
        if (Regex.IsMatch(q, @"(?:phoi|mac|ket hop|mix)\s+(?:voi\s+|cung\s+)?(?:ao khoac|khoac|blazer|cardigan)|\b(?:ao khoac|khoac|blazer|cardigan)\s+(?:nao|gi)\b")) return StylingTarget.Outerwear;
        if (Regex.IsMatch(q, @"(?:phoi|mac|ket hop|mix)\s+(?:voi\s+|cung\s+)?(?:quan|chan vay)|\b(?:quan|chan vay)\s+(?:nao|gi)\b")) return StylingTarget.Bottom;
        if (Regex.IsMatch(q, @"(?:phoi|mac|ket hop|mix)\s+(?:voi\s+|cung\s+)?(?:ao|so mi|thun|polo)|\b(?:ao|so mi|thun|polo)\s+(?:nao|gi)\b")) return StylingTarget.Top;
        var bottom = Has(q, "quan", "chan vay");
        var top = Has(q, "ao ", "so mi", "thun", "polo") || q.EndsWith("ao");
        return bottom && !top ? StylingTarget.Top : top && !bottom ? StylingTarget.Bottom :
            Has(q, "dam", "vay lien") ? StylingTarget.Outerwear : StylingTarget.Any;
    }

    public static SizeAdvice? RecommendSize(int? height, int? weight, string? gender, FitPreference fit, BodyShape shape) // Gợi ý size dựa trên chiều cao, cân nặng, giới tính, sở thích form dáng và hình dáng cơ thể
    {
        if (height == null && weight == null) return null;
        var male = gender == "MALE";
        int H(int cm) => (male ? new[] { 165, 172, 178, 184 } : new[] { 156, 164, 170, 176 }).Count(x => cm >= x);
        int W(int kg) => (male ? new[] { 57, 66, 75, 84 } : new[] { 46, 54, 62, 71 }).Count(x => kg >= x);
        var rec = new List<string>();
        string explanation;
        if (weight == null)
        {
            var h = H(height!.Value);
            if (gender == null)
            {
                if (h == 0 || height <= 165) rec.AddRange(["S", "M"]);
                else if (h == 4) rec.AddRange(["XL", "XXL"]);
                else rec.AddRange([Sizes[h], Sizes[Math.Min(h + 1, 4)]]);
            }
            else
            {
                rec.Add(Sizes[h]);
                int alt = fit == FitPreference.Relaxed || shape == BodyShape.Curvy ? Math.Min(h + 1, 4) :
                    h > 0 && height <= 165 ? h - 1 : Math.Min(h + 1, 4);
                if (alt != h) rec.Add(Sizes[alt]);
            }
            explanation = $"Với chiều cao {FormatHeight(height.Value)}, bạn có thể tham khảo Size {string.Join(" hoặc ", rec)}.";
        }
        else
        {
            var w = W(weight.Value);
            var h = height.HasValue ? H(height.Value) : w;
            var index = Math.Max(w, h);
            if (fit == FitPreference.Relaxed) index = Math.Min(4, index + 1);
            else if (fit == FitPreference.Slim) index = Math.Min(w, h);
            rec.Add(Sizes[index]);
            if (height.HasValue && Math.Abs(w - h) >= 1 && index != Math.Min(w, h)) rec.Add(Sizes[Math.Min(w, h)]);
            else if (shape == BodyShape.Curvy && index < 4) rec.Add(Sizes[index + 1]);
            explanation = $"Với số đo {(gender == "FEMALE" ? "Nữ " : male ? "Nam " : "")}{(height.HasValue ? $"cao {FormatHeight(height.Value)}, " : "")}nặng {weight}kg, Size {rec[0]} là gợi ý tham khảo";
            if (rec.Count > 1) explanation += $", có thể cân nhắc Size {rec[1]} tùy form";
            explanation += ".";
        }
        var missing = new List<string>();
        if (weight == null) missing.Add("cân nặng (kg)");
        if (height == null) missing.Add("chiều cao");
        if (gender == null) missing.Add("bạn tìm đồ Nam hay Nữ");
        if (missing.Count > 0) explanation += " Bạn cho mình biết thêm " + string.Join(" và ", missing) + " nhé.";
        explanation += " Nên đối chiếu bảng size và số đo thực tế của từng mẫu.";
        return new(rec[0], rec.Distinct().ToArray(), explanation, weight == null, height == null, gender == null);
    }

    public static bool MatchesSize(string variant, string wanted)
    {
        string Canonical(string x) => x.Trim().ToUpperInvariant() == "2XL" ? "XXL" : x.Trim().ToUpperInvariant();
        return Canonical(variant) == Canonical(wanted) || variant.Contains("FREE", StringComparison.OrdinalIgnoreCase);
    }

    public static bool MatchesStyling(string text, StylingTarget target) => target switch
    {
        StylingTarget.Bottom => Has(text, "quan", "chan vay", "culottes", "jogger", "short", "jean"),
        StylingTarget.Top => Has(text, "ao", "so mi", "thun", "polo", "len", "hoodie", "khoac", "blazer") && !Has(text, "quan", "chan vay", "dam"),
        StylingTarget.Outerwear => Has(text, "khoac", "blazer", "cardigan", "trench", "hoodie"),
        _ => true
    };

    public static int FashionScore(string full, FashionContext fashion, StylingTarget styling, BodyShape shape) => fashion switch
    {
        FashionContext.Office => Has(full, "so mi", "quan tay", "blazer", "cong so", "chan vay", "vest", "dam") ? 35 : 0,
        FashionContext.PartyDate => Has(full, "dam", "lua", "hoa nhi", "midi", "blazer", "so mi", "da hoi", "sang") ? 35 : 0,
        FashionContext.BeachTravel => Has(full, "hoa nhi", "linen", "short", "culottes", "dam", "cotton", "polo", "thun") ? 35 : 0,
        FashionContext.SchoolDaily => Has(full, "ao thun", "oversize", "jean", "jogger", "kaki", "hoodie", "basic", "polo") ? 35 : 0,
        FashionContext.SportGym => Has(full, "gym", "the thao", "dry-fit", "dryfit", "co gian", "jogger", "short", "thun") ? 40 : 0,
        FashionContext.ColdWeather => Has(full, "khoac", "hoodie", "ni", "len", "blazer", "denim", "cardigan", "trench") ? 40 : 0,
        FashionContext.Gift => Has(full, "so mi", "dam", "ao thun", "khoac", "polo", "basic", "lua") ? 20 : 0,
        FashionContext.StylingMatch => MatchesStyling(full, styling) ? 40 : 0,
        FashionContext.BodyFlatter => shape switch
        {
            BodyShape.Curvy => Has(full, "oversize", "suong", "ong rong", "culottes", "den", "toi mau", "a-line", "midi") ? 35 : 0,
            BodyShape.Petite => Has(full, "dang ngan", "cap cao", "short", "chan vay", "midi", "croptop", "slim") ? 35 : 0,
            BodyShape.SlimTall => Has(full, "oversize", "linen", "blazer", "len", "hoodie", "ong rong", "be", "trang") ? 35 : 0,
            _ => 0
        },
        FashionContext.Hiking => Has(full, "the thao", "jogger") ? 45 : Has(full, "ao khoac") && !full.Contains("blazer") ? 35 : 0,
        _ => 0
    };

    public static (string Label, string Guidance) Describe(FashionContext context) => context switch
    {
        FashionContext.Office => ("Đi làm / Công sở", "Ưu tiên lịch sự, thanh lịch, dễ phối."),
        FashionContext.PartyDate => ("Đi tiệc / Đám cưới / Hẹn hò", "Ưu tiên nổi bật, sang trọng, tinh tế."),
        FashionContext.BeachTravel => ("Đi biển / Du lịch / Dạo phố", "Ưu tiên thoáng mát, thoải mái."),
        FashionContext.SchoolDaily => ("Đi học / Mặc hằng ngày", "Ưu tiên trẻ trung, dễ phối."),
        FashionContext.SportGym => ("Thể thao / Tập gym", "Ưu tiên đồ dễ vận động."),
        FashionContext.ColdWeather => ("Trời lạnh / Giữ ấm", "Ưu tiên áo khoác và trang phục dài tay."),
        FashionContext.Gift => ("Mua làm quà tặng", "Ưu tiên mẫu dễ mặc, màu trung tính."),
        FashionContext.StylingMatch => ("Phối đồ / Mix & Match", "Chỉ gợi ý đúng loại món cần phối."),
        FashionContext.BodyFlatter => ("Tư vấn tôn dáng", "Tư vấn theo sở thích, tỷ lệ trang phục và sự thoải mái."),
        FashionContext.Hiking => ("Đi núi / Dã ngoại", "Gợi ý đồ dễ vận động; không cam kết bảo hộ hoặc chống nước."),
        _ => ("Chung", "")
    };

    public static string ShapeGuidance(BodyShape shape) => shape switch
    {
        BodyShape.Curvy => "Nếu khách thích form thoải mái, gợi ý dáng suông, cạp cao hoặc oversize nhẹ; ưu tiên sở thích của khách.",
        BodyShape.Petite => "Nếu khách muốn tạo hiệu ứng kéo dài tỷ lệ, gợi ý cạp cao, dáng ngắn gọn và tránh form quá dài nếu khách không thích.",
        BodyShape.SlimTall => "Nếu khách thích thêm lớp phối và tạo thể tích trang phục, gợi ý layering, chất vải đứng form hoặc màu sáng.",
        _ => ""
    };
}
