using PdfSharp.Drawing;
using PdfSharp.Pdf;
using System.Globalization;
using System.Text.Json;

public sealed partial class CatalogController
{
    // Kích thước tính bằng point trên A4. Biểu đồ vector giữ nét khi phóng to hoặc in.
    sealed class DailyPdf(JsonElement data) : IDisposable
    {
        const string Navy = "0F1C34", Blue = "2563EB", Green = "07866C", Gray = "53657B",
            Red = "BC3748", Gold = "B76411", White = "FFFFFF", Light = "F3F6FB", Border = "DFE7F1";
        const double L = 30, W = 535, Bottom = 797;
        readonly PdfDocument doc = new();
        readonly Dictionary<(double, bool), XFont> fonts = new();
        readonly CultureInfo vi = CultureInfo.GetCultureInfo("vi-VN");
        XGraphics g = null!;
        double y;
        string section = "";
        static XColor Color(string hex) => XColor.FromArgb(Convert.ToInt32(hex, 16) | unchecked((int)0xff000000));
        static XSolidBrush Ink(string hex) => new(Color(hex));
        XFont Font(double size, bool bold = false)
        {
            if (!fonts.TryGetValue((size, bold), out var f))
                fonts[(size, bold)] = f = new XFont("Arial", size, bold ? XFontStyleEx.Bold : XFontStyleEx.Regular);
            return f;
        }
        void Box(double x, double top, double w, double h, string fill) =>
            g.DrawRectangle(Ink(fill), x, top, w, h);
        void Text(string text, double x, double top, double width, double size = 9, string color = Navy,
            bool bold = false, int align = 0)
        {
            if (string.IsNullOrWhiteSpace(text)) return;
            var f = Font(size,bold);
            while (size > 6 && g.MeasureString(text, f).Width > width)
                f = Font(size -= .5, bold);
            if (g.MeasureString(text,f).Width > width)
            {
                while (text.Length > 1 && g.MeasureString(text + "…",f).Width > width) text = text[..^1];
                text += "…";
            }
            g.DrawString(text, f, Ink(color), new XRect(x,top,width,size+5),
                align == 1 ? XStringFormats.TopCenter : align == 2 ? XStringFormats.TopRight : XStringFormats.TopLeft);
        }
        List<string> Wrap(string text, double width, double size)
        {
            var lines = new List<string>();
            var font = Font(size);
            foreach (var part in text.Split('\n'))
            {
                var line = "";
                foreach (var word in part.Split(' ', StringSplitOptions.RemoveEmptyEntries))
                {
                    var next = line.Length == 0 ? word : line + " " + word;
                    if (g.MeasureString(next,font).Width <= width) { line = next; continue; }
                    if (line.Length > 0) lines.Add(line);
                    line = "";
                    foreach (var c in word)
                    {
                        if (g.MeasureString(line+c,font).Width > width) { lines.Add(line); line = ""; }
                        line += c;
                    }
                }
                if (line.Length > 0) lines.Add(line);
            }
            return lines;
        }
        string S(string key) => data.GetProperty(key).ToString();
        decimal N(string key) => data.GetProperty(key).GetDecimal();
        JsonElement[] Rows(string key) => data.GetProperty(key).EnumerateArray().ToArray();
        string P(decimal n) => n.ToString("0.0", vi) + "%";
        public static string Label(string value) => value switch {
            "PENDING" => "Chờ duyệt", "CONFIRMED" => "Đã xác nhận", "SHIPPING" => "Đang giao",
            "COMPLETED" => "Hoàn tất", "CANCELLED" => "Đã hủy", "BANK_TRANSFER" => "Chuyển khoản",
            "WALLET" or "E_WALLET" => "Ví điện tử", _ => value };
        void Page(string title)
        {
            section = title;
            g?.Dispose();
            var page = doc.AddPage();
            page.Size = PdfSharp.PageSize.A4;
            g = XGraphics.FromPdfPage(page);
            Box(0,0,596,73,Navy);
            Box(0,73,596,3,Blue);
            Text("F A S H I O N S H O P    /    " + title.ToUpper(vi),L,15,360,8,"99C9FF",true);
            Text("Báo cáo doanh thu & vận hành",L,32,367,19,White,true);
            Text(S("weekday") + ", " + S("reportDate"),395,20,170,10,White,true,2);
            Text("Xuất lúc " + S("generatedAt"),380,39,185,8,"C4D4EB",false,2);
            Box(L,809,W,1,Border);
            Text("FashionShop   /   Quản trị kinh doanh     •     .NET + n8n",L,817,400,8,Gray);
            Text("Trang " + doc.PageCount.ToString("00"),465,816,100,9,Blue,true,2);
            y = 92;
        }
        void Room(double h) { if (y+h > Bottom) Page(section); }
        void Title(string title)
        {
            Room(54);
            Text(title,L,y,W,13,Navy,true);
            Box(L,y+21,W,1,Border);
            Box(L,y+20,38,2,Blue);
            y += 32;
        }
        void Card(int i,string label,string value,string sub,string color)
        {
            double x=L+136*i;
            Box(x,y,127,74,Light); Box(x,y,127,3,color);
            Text(label,x+8,y+12,111,8,Gray,true);
            Text(value,x+8,y+26,111,15,color,true);
            Text(sub,x+8,y+52,111,8,Gray);
        }
        void Stats(int column,string title,params (string, string)[] rows)
        {
            double x=L+column*273;
            Text(title,x,y,262,10,Blue,true);
            int i=0;
            foreach (var (label,value) in rows)
            {
                double yy=y+19+i*20;
                if (i++%2==0) Box(x,yy,262,20,Light);
                Text(label,x+6,yy+4,145,8.5,Gray);
                Text(value,x+151,yy+4,104,8.5,Navy,true,2);
            }
        }
        string Leader(string key)
        {
            var rows = Rows(key).OrderByDescending(x=>x.GetProperty("quantity").GetInt32()).ToArray();
            return rows.Length == 0 ? "—" : Label(rows[0].GetProperty("label").ToString())+"  "+P(rows[0].GetProperty("percent").GetDecimal());
        }
        string Change(decimal current, decimal previous) => previous == 0 ?
            (current == 0 ? "Cả hai ngày đều bằng 0" : "Hôm qua bằng 0") :
            (current == previous ? "Bằng hôm qua" : (current > previous ? "Tăng " : "Giảm ")+P(Math.Abs(current-previous)*100/previous)+" so với hôm qua");
        void Overview()
        {
            Page("Tổng quan");
            var top = Rows("topProducts");
            Box(L,y,W,76,"EDF4FF");
            Box(L,y,3,76,Blue);
            Text("TÓM TẮT CHO QUẢN TRỊ VIÊN",44,y+9,480,8,Blue,true);
            Text($"{S("orderCount")} đơn hợp lệ mang về {Money(N("revenue"))} từ {S("soldProducts")} sản phẩm.",44,y+24,510,11,Navy,true);
            Text(top.Length==0 ? "Không có sản phẩm bán ra." : $"Bán nhiều nhất: {top[0].GetProperty("productName")}  •  {top[0].GetProperty("soldQuantity")} sản phẩm",44,y+42,505);
            Text($"{S("overduePendingOrders")} đơn chờ trên 2 giờ   •   {S("outOfStockVariants")} biến thể hết hàng   •   {S("lowStockVariants")} biến thể còn từ 1 đến 5",44,y+57,510,8.5,Gray);
            y+=92;
            Title("1. Chỉ số kinh doanh trong ngày");
            Card(0,"DOANH THU",Money(N("revenue")),Change(N("revenue"),N("yesterday")),Blue);
            Card(1,"ĐƠN HỢP LỆ / TỔNG",S("orderCount")+" / "+S("totalOrders"),Change(N("orderCount"),N("yesterdayOrders")),Green);
            Card(2,"TRUNG BÌNH / ĐƠN",Money(N("averageOrderValue")),N("itemsPerOrder").ToString("0.0",vi)+" món / đơn","7352B4");
            Card(3,"CHỜ DUYỆT / HỦY",S("pendingOrders")+" / "+S("cancelledOrders"),"Tỷ lệ hủy "+P(N("cancelRate")),Gold);
            y+=88;
            Stats(0,"Tài chính và khuyến mãi",("Tiền hàng",Money(N("grossRevenue"))),("Giảm giá ("+P(N("discountRate"))+")",Money(N("discountAmount"))),
                ("Phí giao hàng",Money(N("shippingFees"))),("Doanh thu hôm qua",Money(N("yesterday"))),("Bình quân 7 ngày trước",Money(N("averagePreviousWeek"))));
            Stats(1,"Đơn hàng và tồn kho",("Hoàn tất / Đang giao",S("completedOrders")+" / "+S("shippingOrders")),
                ("Đã xác nhận",S("confirmedOrders")),("Chờ duyệt trên 2 giờ",S("overduePendingOrders")),("Biến thể hết hàng",S("outOfStockVariants")),("Biến thể sắp hết",S("lowStockVariants")));
            y+=128;
            Text($"Size bán nhiều: {Leader("sizes")}      •      Màu: {Leader("colors")}      •      Theo số đơn: {Leader("paymentChannels")}",L,y,W,9,Gray,true);
            y+=25;
            Title("2. Biểu đồ kinh doanh");
            var trend = Rows("trend7Days");
            var amounts=trend.Select(t=>(double)t.GetProperty("revenue").GetDecimal()).ToArray();
            double peak=amounts.Max(), axis=Math.Max(4000,Math.Ceiling(peak/4000)*4000);
            Text("Doanh thu 7 ngày",L,y,245,11,Navy,true);
            Text("Đơn vị: nghìn đồng   /   Cột đậm là ngày báo cáo",245,y,320,8,Gray,false,2);
            y+=42;
            for(int j=0;j<=4;j++){
                double yy=y+36*j;
                Box(76,yy,489,.6,Border);
                Text((axis*(4-j)/4000).ToString("N0",vi),L,yy-5,40,8,Gray,false,2);
            }
            for(int i=0;i<trend.Length;i++){
                double h=144*amounts[i]/axis,x=77+i*69.5;
                if(h>0) Box(x+14,y+144-h,41,h,i==6?Blue:"90BDF9");
                Text((amounts[i]/1000).ToString("#,##0.##",vi),x,y+128-h,69,8.5,Navy,true,1);
                Text(trend[i].GetProperty("label").ToString(),x,y+151,69,9,i==6?Blue:Gray,true,1);
                Text(trend[i].GetProperty("orders")+" đơn",x,y+165,69,8,Gray,false,1);
            }
            y+=192;
            Text("Tổng 7 ngày: "+Money((decimal)amounts.Sum())+"     •     "+(peak==0?"Chưa có doanh thu":"Cao nhất: "+trend[Array.IndexOf(amounts,peak)].GetProperty("label")+"  /  "+Money((decimal)peak)),L,y,W,9,Blue,true);
            Text("Doanh thu tính theo tổng tiền các đơn không hủy, gồm phí giao hàng và đã trừ giảm giá.",L,y+18,W,8.5,Gray);
        }
        void Ring(double x,string title,(string label, decimal value)[] points,bool money)
        {
            string[] colors=[Blue,Green,"E69A31","805EC0",Red,"409BA8"];
            Text(title,x,y,260,11,Navy,true);
            decimal sum=points.Sum(t=>t.value);
            double a=-90;
            Box(x,y+22,261,168,Light);
            g.DrawEllipse(Ink(Border),x+11,y+52,108,108);
            for(int i=0;i<points.Length;i++){
                var (label,value)=points[i];
                string color=colors[i%colors.Length];
                double angle=sum==0?0:(double)(360*value/sum);
                if(angle>=360) g.DrawEllipse(Ink(color),x+11,y+52,108,108);
                else if(angle>0) g.DrawPie(Ink(color),x+11,y+52,108,108,a,angle);
                a+=angle;
                double yy=y+32+i*30;
                Box(x+130,yy+2,7,7,color);
                Text(label,x+142,yy,70,8,Navy,true);
                Text(P(Ratio(value,sum)),x+212,yy,42,8,Gray,true,2);
                Text(money?Money(value):value+" đơn",x+142,yy+11,106,8,Gray);
            }
            g.DrawEllipse(Ink(White),x+26,y+67,78,78);
            Text(money?Money(sum):sum+" đơn",x+31,y+98,68,11,Navy,true,1);
            if(points.Length==0) Text("Chưa có dữ liệu",x+126,y+101,130,9,Gray);
        }
        void Charts()
        {
            Page("Phân tích");
            Title("Doanh số sản phẩm và cơ cấu đơn hàng");
            var top=Rows("topProducts").OrderByDescending(x=>x.GetProperty("revenue").GetDecimal()).ToArray();
            Text("Tiền hàng theo sản phẩm",L,y,W,11,Navy,true);
            y+=20;
            Text("Xếp theo tiền hàng trong nhóm bán chạy, trước khi trừ voucher và cộng phí giao hàng.",L,y,W,9,Gray);
            y+=30;
            var max=top.Length==0?0:top[0].GetProperty("revenue").GetDecimal();
            if(top.Length==0){Text("Không phát sinh sản phẩm bán ra trong ngày.",L,y,W,10,Gray); y+=35;}
            foreach(var p in top){
                var value=p.GetProperty("revenue").GetDecimal();
                Text(p.GetProperty("productName")+"   /   "+p.GetProperty("soldQuantity")+" món",L,y,390,9,Navy,true);
                Text(Money(value),420,y,145,9,Green,true,2);
                Box(L,y+16,W,8,Light);
                if(value>0)Box(L,y+16,W*(double)(value/max),8,"10AC82");
                y+=38;
            }
            var share=top.Take(3).Sum(t=>t.GetProperty("revenue").GetDecimal());
            if(N("grossRevenue")>0 && top.Length>0)
                Text($"{Math.Min(3,top.Length)} mẫu dẫn đầu trong biểu đồ chiếm "+P(Ratio(share,N("grossRevenue")))+" tiền hàng.",L,y,W,9,Green,true);
            y+=36;
            Ring(L,"Trạng thái của tất cả đơn", [("Chờ duyệt",N("pendingOrders")),("Đã xác nhận",N("confirmedOrders")),("Đang giao",N("shippingOrders")),("Hoàn tất",N("completedOrders")),("Đã hủy",N("cancelledOrders"))],false);
            Ring(304,"Doanh thu theo thanh toán",Rows("paymentChannels").Select(v=>(Label(v.GetProperty("label").ToString()),v.GetProperty("amount").GetDecimal())).ToArray(),true);
            y+=203;
            Text("Biểu đồ bên trái tính theo số đơn. Biểu đồ bên phải tính theo giá trị đơn không hủy.",L,y,W,8.5,Gray);
            y+=32;
            Title("Cỡ và màu được chọn nhiều nhất");
            foreach(var key in new[]{"sizes","colors"}){
                var rows=Rows(key).OrderByDescending(r=>r.GetProperty("quantity").GetInt32()).Take(4);
                Text(key=="sizes"?"Kích cỡ":"Màu sắc",L,y,80,9,Blue,true);
                var labels=string.Join("     •     ",rows.Select(v=>v.GetProperty("label")+"  "+P(v.GetProperty("percent").GetDecimal())));
                Text(labels.Length==0?"Chưa có sản phẩm bán ra":labels,L+78,y,W-78,9);
                y+=23;
            }
        }
        void Tip(string heading,string body,string color)
        {
            var lines=Wrap(body,W-28,9);
            double h=35+lines.Count*13;
            Room(h+9);
            Box(L,y,W,h,Light); Box(L,y,3,h,color);
            Text(heading,L+13,y+8,W-25,10,color,true);
            y+=24;
            foreach(var line in lines){Text(line,L+13,y,W-28);y+=13;}
            y+=20;
        }
        void AnalysisPage(string? note)
        {
            Page("Hành động");
            Title("3. Đánh giá và đề xuất");
            if(string.IsNullOrWhiteSpace(note)){
                Tip("Tóm tắt tự động từ số liệu cửa hàng",
                    $"Doanh thu {Money(N("revenue"))}. {Change(N("revenue"),N("yesterday"))}. Bình quân 7 ngày trước đạt {Money(N("averagePreviousWeek"))} mỗi ngày. Chưa có nhận xét từ AI cho lần xuất này.",Blue);
            }else{
                foreach(var part in note.Replace("**","").Replace("\r","").Split('\n',StringSplitOptions.TrimEntries|StringSplitOptions.RemoveEmptyEntries)){
                    foreach(var line in Wrap(part.TrimStart('#',' '),W-20,10)){
                        Room(17); Box(L,y,2,16,Blue);Text(line,L+12,y,W-20,10);y+=16;
                    }
                    y+=5;
                }
                y+=10;
            }
            Title("4. Việc cần xem xét và xử lý");
            if(N("overduePendingOrders")>0)Tip("Đơn chờ duyệt quá 2 giờ",S("overduePendingOrders")+" đơn cần xác nhận. Kiểm tra tồn kho và liên hệ khách theo thứ tự đặt hàng.",Red);
            if(N("outOfStockVariants")+N("lowStockVariants")>0)
                Tip("Kiểm tra tồn kho",$"{S("outOfStockVariants")} biến thể đã hết, {S("lowStockVariants")} biến thể còn tối đa 5. Đối chiếu màu và cỡ ở bảng 5B trước khi quyết định nhập thêm.",Red);
            if(N("cancelledOrders")>0)Tip("Đơn hủy",S("cancelledOrders")+" đơn đã hủy, chiếm "+P(N("cancelRate"))+". Đối chiếu lý do hủy theo mã đơn ở phụ lục.",Gold);
            Tip("Doanh thu trong ngày",Change(N("revenue"),N("yesterday"))+". "+(N("revenue")<N("averagePreviousWeek")?
                "Doanh thu thấp hơn bình quân 7 ngày trước. Kiểm tra số đơn và giá trị mỗi đơn trước khi điều chỉnh khuyến mãi.":
                "Theo dõi tỷ lệ hủy và lợi thế của nhóm sản phẩm bán chạy trong ngày tiếp theo."),Blue);
            var top=Rows("topProducts");
            if(top.Length>0)Tip("Mẫu bán nhiều nhất",top[0].GetProperty("productName")+" bán được "+top[0].GetProperty("soldQuantity")+" món. Kiểm tra khả năng đáp ứng theo từng biến thể trước khi tăng hiển thị.",Green);
            var slow=Rows("slowMovingItems");
            if(slow.Length>0)Tip("Hàng chậm luân chuyển",slow[0].GetProperty("productName")+" còn "+slow[0].GetProperty("currentStock")+" sản phẩm và chưa bán trong 7 ngày. Kiểm tra vị trí trưng bày và cân nhắc bán kèm.",Gold);
            if(N("soldProducts")>0)Tip("Xu hướng lựa chọn","Size phổ biến: "+Leader("sizes")+". Màu phổ biến: "+Leader("colors")+". So sánh thêm với doanh số tuần trước khi nhập hàng.",Green);
        }

        // Lặp tiêu đề cột và ngắt dòng cả khi một đơn hàng dài hơn một trang.
        void Table(string heading, string[] headers, int[] widths, List<string[]> rows)
        {
            void Header(){
                Text(heading,L,y,W,10,Blue,true); y+=17;
                Box(L,y,W,20,Navy);
                double left=L;
                for(int i=0;i<headers.Length;i++){
                    Text(headers[i],left+4,y+5,widths[i]-8,8,White,true);
                    left+=widths[i];
                }
                y+=20;
            }
            Room(68); Header();
            if(rows.Count==0){Text("Không có dữ liệu trong nhóm này.",L+6,y+5,W-10,8.5,Gray);y+=22;}
            int row=0;
            foreach(var values in rows){
                var cells=values.Select((s,i)=>Wrap(s,widths[i]-8,8)).ToArray();
                int n=Math.Max(1,cells.Max(a=>a.Count)),offset=0;
                while(offset<n){
                    if(y+18>Bottom || (offset==0 && n*10+8<650 && y+n*10+8>Bottom)){ Page(section);Header(); }
                    int take=Math.Min(n-offset,(int)((Bottom-y-8)/10));
                    double h=take*10+8,left=L;
                    if(row%2==0) Box(L,y,W,h,Light);
                    for(int i=0;i<cells.Length;i++){
                        for(int j=0;j<take && offset+j<cells[i].Count;j++){
                            var line=cells[i][offset+j];
                            Text(line,left+4,y+4+10*j,widths[i]-8,8,line is "Hết hàng" or "Đã hủy"?Red:Navy);
                        }
                        left+=widths[i];
                    }
                    y+=h;offset+=take;
                }
                row++;
            }
            y+=15;
        }
        public byte[] Render(string? note,List<string[]> stock,List<string[]> orders)
        {
            doc.Info.Title="FashionShop • Báo cáo ngày "+S("reportDate");
            Overview(); Charts(); AnalysisPage(note);
            Page("Chi tiết");
            Title("5. Sản phẩm bán chạy và tồn kho");
            Table("A. Sản phẩm bán chạy theo số lượng",["Sản phẩm","Danh mục","Đã bán","Tiền hàng","Tồn"],[245,98,48,102,42],
                Rows("topProducts").Select(p=>new[]{p.GetProperty("productName").ToString(),p.GetProperty("categoryName").ToString(),p.GetProperty("soldQuantity").ToString(),Money(p.GetProperty("revenue").GetDecimal()),p.GetProperty("currentStock").ToString()}).ToList());
            Table($"B. Cảnh báo tồn kho lúc xuất báo cáo ({stock.Count} biến thể)",["Sản phẩm","Màu / Size","Danh mục","Tồn","Trạng thái"],[224,105,93,40,73],stock);
            // Giữ bảng ngắn cùng phụ lục khi cuối trang không đủ chỗ.
            Room(52 + 18*Rows("slowMovingItems").Length + 105);
            Table("C. Tồn từ 20 sản phẩm và chưa bán trong 7 ngày (tối đa 5 mẫu)",["Sản phẩm","Danh mục","Tồn"],[317,148,70],
                Rows("slowMovingItems").Select(p=>new[]{p.GetProperty("productName").ToString(),p.GetProperty("categoryName").ToString(),p.GetProperty("currentStock").ToString()}).ToList());
            Room(105);
            Title($"6. Phụ lục đơn hàng ({orders.Count} đơn)");
            Table("Theo giờ Việt Nam, bao gồm cả đơn hủy",["Mã đơn","Giờ","Người nhận","Sản phẩm","Tổng tiền","Kênh","Trạng thái"],[110,33,72,133,75,53,59],orders);
            g.Dispose();g=null!;
            using var stream=new MemoryStream();
            doc.Save(stream,false);
            return stream.ToArray();
        }
        public void Dispose(){ g?.Dispose(); doc.Dispose(); }
    }
}
