using ClosedXML.Excel;
using FashionShop.Domain;
using FashionShop.Application;
using System.Text.Json;

namespace FashionShop.Infrastructure;

public static class ExcelReport
{
    static byte[] Bytes(XLWorkbook book)
    {
        using var stream = new MemoryStream();
        book.SaveAs(stream);
        return stream.ToArray();
    }

    public static byte[] Coupons(List<Coupon> rows, Func<Coupon, string> state)
    {
        using var book = new XLWorkbook();
        var sheet = book.AddWorksheet("Coupon");
        var table = sheet.Cell(1, 1).InsertTable(rows.Select(c => new { c.Code, c.Name, c.DiscountType, c.DiscountValue, c.MaxDiscount, c.MinOrderValue, c.Quantity, c.UsedCount, c.PerUserLimit, c.TargetCustomerType, c.ApplicableCategoryId, start = c.StartDate.Local(), end = c.EndDate.Local(), c.Status, computed = state(c), c.Description }));
        table.ShowTotalsRow = true;
        table.Field("Code").TotalsRowLabel = "Tổng";
        foreach (var name in new[]
        {
            "Quantity",
            "UsedCount"
        }

        )
            table.Field(name).TotalsRowFunction = XLTotalsRowFunction.Sum;
        return Bytes(book);
    }

    public static byte[] Statistics(JsonElement report)
    {
        using var book = new XLWorkbook();
        var overview = book.AddWorksheet("Tổng quan & KPI");
        overview.Cell(1, 1).Value = "FashionShop • " + report.GetProperty("dateRangeLabel").GetString();
        overview.Cell(1, 1).Style.Font.Bold = true;
        overview.Cell(3, 1).Value = "Chỉ tiêu";
        overview.Cell(3, 2).Value = "Giá trị";
        overview.Cell(3, 3).Value = "Tăng trưởng (%)";
        int row = 4;
        foreach (var (key, label) in new[] { ("revenueKpi", "Doanh thu"), ("ordersKpi", "Đơn hàng"),
            ("aovKpi", "Giá trị đơn trung bình"), ("soldProductsKpi", "Sản phẩm đã bán") })
        {
            var kpi = report.GetProperty(key);
            overview.Cell(row, 1).Value = label;
            overview.Cell(row, 2).Value = kpi.GetProperty("value").GetDecimal();
            overview.Cell(row++, 3).Value = kpi.GetProperty("growthRate").GetDecimal();
        }
        overview.Column(1).Width = 44;
        overview.Columns(2, 3).Width = 22;
        overview.Column(2).Style.NumberFormat.Format = "#,##0";
        overview.Range("A3:C3").Style.Font.Bold = true;

        var detail = book.AddWorksheet("Chi tiết đơn hàng");
        detail.Cell(1, 1).InsertTable(report.GetProperty("weeklyData").EnumerateArray()
            .SelectMany(period => period.GetProperty("items").EnumerateArray()).Select(x => new
            {
                Ngày = x.GetProperty("formattedSoldDate").GetString(),
                Mã_đơn = x.GetProperty("orderCode").GetString(),
                Sản_phẩm = x.GetProperty("productName").GetString(),
                Màu = x.GetProperty("color").GetString(), Size = x.GetProperty("size").GetString(),
                Số_lượng = x.GetProperty("quantity").GetInt32(), Đơn_giá = x.GetProperty("unitPrice").GetDecimal(),
                Thành_tiền = x.GetProperty("totalPrice").GetDecimal()
            }));
        var top = book.AddWorksheet("Top sản phẩm");
        top.Cell(1, 1).InsertTable(report.GetProperty("topProducts").EnumerateArray().Select(x => new
        {
            Hạng = x.GetProperty("rank").GetInt32(), Sản_phẩm = x.GetProperty("productName").GetString(),
            Danh_mục = x.GetProperty("categoryName").GetString(), Đã_bán = x.GetProperty("soldQuantity").GetInt32(),
            Doanh_thu = x.GetProperty("revenue").GetDecimal(), Tỷ_trọng = x.GetProperty("share").GetDecimal(),
            Tồn_kho = x.GetProperty("currentStock").GetInt32(), Đề_xuất = x.GetProperty("recommendation").GetString()
        }));
        foreach (var sheet in new[] { detail, top })
        {
            sheet.Columns(1, 8).Width = 21;
            sheet.Column(2).Width = 32;
            sheet.Column(3).Width = 32;
            sheet.SheetView.FreezeRows(1);
        }
        return Bytes(book);
    }
}
