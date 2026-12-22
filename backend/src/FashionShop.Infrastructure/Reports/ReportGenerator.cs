using FashionShop.Application;
using FashionShop.Domain;
using System.Text.Json;

namespace FashionShop.Infrastructure;

public sealed class ReportGenerator : IReportGenerator
{
    public byte[] Coupons(List<Coupon> rows, Func<Coupon, string> state) => ExcelReport.Coupons(rows, state);
    public byte[] Statistics(JsonElement report) => ExcelReport.Statistics(report);
    public byte[] Daily(JsonElement report, string? note, List<string[]> stock, List<string[]> orders)
    {
        using var pdf = new DailyPdf(report);
        return pdf.Render(note, stock, orders);
    }
    public string Label(string value) => DailyPdf.Label(value);
}
