using PdfSharp.Fonts;

namespace FashionShop.Infrastructure;

// PDFsharp Core cần bộ phân giải font trên Linux. Liberation Sans tương thích
// kích thước Arial, hỗ trợ tiếng Việt và được cài trong Dockerfile.
public sealed class LinuxReportFontResolver : IFontResolver
{
    const string DirectoryPath = "/usr/share/fonts/truetype/liberation";

    public FontResolverInfo? ResolveTypeface(string familyName, bool isBold, bool isItalic)
    {
        if (!string.Equals(familyName, "Arial", StringComparison.OrdinalIgnoreCase)) return null;
        return new FontResolverInfo((isBold, isItalic) switch
        {
            (true, true) => "LiberationSans-BoldItalic",
            (true, false) => "LiberationSans-Bold",
            (false, true) => "LiberationSans-Italic",
            _ => "LiberationSans-Regular"
        });
    }

    public byte[]? GetFont(string faceName) => faceName switch
    {
        "LiberationSans-BoldItalic" or "LiberationSans-Bold" or
        "LiberationSans-Italic" or "LiberationSans-Regular" =>
            File.ReadAllBytes(Path.Combine(DirectoryPath, faceName + ".ttf")),
        _ => null
    };
}
