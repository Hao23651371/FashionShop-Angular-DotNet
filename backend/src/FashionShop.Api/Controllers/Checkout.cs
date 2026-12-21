using Microsoft.AspNetCore.Authorization;
using System.Text.Json.Serialization;

[Authorize]
public sealed partial class CheckoutController(Shop db, IConfiguration config, OrderLifecycle lifecycle, IOrderNotifier notifier) : ShopController(db)
{
    IQueryable<CartItem> CartRows => Db.CartItems.Where(i => i.UserProfileId == Uid);

    record Line(long CartItemId, [property: JsonIgnore] Product Product, [property: JsonIgnore] ProductVariant Variant, int Quantity)
    {
        public long VariantId => Variant.Id;
        public long ProductId => Product.Id;
        public string ProductName => Product.Name;
        public string? ImageUrl => Product.ImageUrl;
        public string Color => Variant.Color;
        public string Size => Variant.Size;
        public string? Sku => Variant.Sku;
        public decimal UnitPrice => Product.Current();
        public decimal OriginalPrice => Product.Price;
        public bool OnSale => UnitPrice < OriginalPrice;
        public int StockQuantity => Variant.StockQuantity;
        public decimal LineSubtotal => Quantity * UnitPrice;
    }

    Line Read(long id, int qty, long cartId = 0)
    {
        var v = Get(Db.ProductVariants.Find(id));
        var p = Get(Visible.SingleOrDefault(x => x.Id == v.ProductId));
        Check(v.Status == "ACTIVE" && qty > 0);
        return new(cartId, p, v, qty);
    }

    List<Line> Lines(long? id = null, int qty = 1, bool checkout = true)
    {
        List<Line> rows = id.HasValue ? [Read(id.Value, qty)] :
            (from i in VisibleCart
             join v in Db.ProductVariants on i.VariantId equals v.Id
             join p in Db.Products on v.ProductId equals p.Id
             orderby i.AddedAt descending
             select new Line(i.Id, p, v, i.Quantity)).ToList();
        Check(rows.All(i => i.Quantity > 0));
        if (checkout)
        {
            Check(rows.Count > 0, "Giỏ hàng trống");
            Check(rows.All(i => i.StockQuantity >= i.Quantity), "Không đủ hàng", 409);
        }

        return rows;
    }

    [HttpGet("cart")]
    public object Cart() => Summary(null);
    object Summary(int? itemQuantity)
    {
        var items = Lines(checkout: false);
        return new
        {
            items,
            itemQuantity,
            cartCount = items.Sum(i => i.Quantity),
            subtotal = items.Sum(i => i.LineSubtotal),
            shippingFee = items.Count == 0 ? 0 : Shipping(items),
            message = "Đã cập nhật giỏ hàng"
        };
    }

    public record AddInput(long VariantId, int Quantity = 1);
    public record QuantityInput(int Quantity);
    [HttpPost("cart/items")]
    public object Add(AddInput r)
    {
        using var tx = LockCart();
        var line = Read(r.VariantId, r.Quantity);
        Check(line.StockQuantity > 0, "Hết hàng");
        var row = CartRows.SingleOrDefault(i => i.VariantId == r.VariantId) ?? new CartItem
        {
            UserProfileId = Uid,
            VariantId = r.VariantId,
            AddedAt = Now
        };
        if (row.Id == 0)
            Db.Add(row);
        row.Quantity = (int)Math.Min(line.StockQuantity, (long)row.Quantity + r.Quantity);
        Db.SaveChanges();
        var result = Summary(row.Quantity);
        tx.Commit();
        return result;
    }

    [HttpPut("cart/items/{cartItemId}")]
    public object Update(long cartItemId, QuantityInput r)
    {
        using var tx = LockCart();
        var row = Get(Db.CartItems.Find(cartItemId));
        Check(row.UserProfileId == Uid, "Không có quyền", 403);
        var quantity = r.Quantity <= 0 ? 0 : Math.Min(r.Quantity, Read(row.VariantId, r.Quantity).StockQuantity);
        Check(r.Quantity <= 0 || quantity > 0, "Sản phẩm vừa hết hàng. Bạn có thể xóa khỏi giỏ.", 409);
        if (quantity == 0)
            Db.Remove(row);
        else
            row.Quantity = quantity;
        Db.SaveChanges();
        var result = Summary(quantity);
        tx.Commit();
        return result;
    }

    [HttpDelete("cart/items/{cartItemId}")]
    public object Remove(long cartItemId) => Update(cartItemId, new(0));
    [HttpDelete("cart")]
    public object Clear()
    {
        using var tx = LockCart();
        CartRows.ExecuteDelete();
        var result = Summary(0);
        tx.Commit();
        return result;
    }

    Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction LockCart()
    {
        var tx = Db.Database.BeginTransaction();
        try
        {
            // Khóa theo khách hàng kể cả khi chưa có dòng giỏ cho SKU này.
            Db.Database.ExecuteSqlInterpolated($"SELECT pg_advisory_xact_lock({-Uid})");
            return tx;
        }
        catch
        {
            tx.Dispose();
            throw;
        }
    }

    static decimal Discount(Coupon c, List<Line> rows) => c.Discount(rows.Where(i => c.ApplicableCategoryId == null || i.Product.CategoryId == c.ApplicableCategoryId).Sum(i => i.LineSubtotal), Shipping(rows));
    // Ngưỡng tính theo giá bán hiện tại của toàn giỏ, trước khi trừ voucher.
    static decimal Shipping(List<Line> rows) => Rules.CalculateShippingFee(rows.Sum(i => i.LineSubtotal));
    string? Reason(Coupon c, List<Line> rows)
    {
        if (c.Status != "ACTIVE" || c.StartDate > Now || c.EndDate < Now || c.Quantity <= c.UsedCount)
            return "Mã đã hết hiệu lực";
        if (rows.Sum(i => i.LineSubtotal) < c.MinOrderValue)
            return "Chưa đủ giá trị đơn tối thiểu";
        if (c.ApplicableCategoryId != null && !rows.Any(i => i.Product.CategoryId == c.ApplicableCategoryId))
            return "Sai danh mục";
        if (c.DiscountType == "FREESHIP" && Shipping(rows) == 0)
            return "Đơn từ 1.000.000 ₫ đã được miễn phí giao hàng. Bạn có thể chọn mã khác.";
        var orders = Db.Orders.Where(o => o.UserProfileId == Uid);
        if (c.TargetCustomerType == "NEW_CUSTOMER" && orders.Any())
            return "Chỉ dành cho khách mới";
        if (orders.Count(o => o.CouponId == c.Id && o.Status != "CANCELLED") >= c.PerUserLimit)
            return "Đã hết lượt sử dụng";
        return null;
    }

    Coupon? FindCode(string? code) => string.IsNullOrWhiteSpace(code) ? null : Db.Coupons.SingleOrDefault(c => c.Code == code.Trim().ToUpperInvariant());
    string Qr(decimal amount, string memo) => "https://img.vietqr.io/image/" + config["Bank:Id"] + "-" + config["Bank:Account"] + "-compact2.png?amount=" + decimal.Round(amount).ToString("0") + "&addInfo=" + Uri.EscapeDataString(memo) + "&accountName=" + Uri.EscapeDataString(config["Bank:Holder"] ?? "");
    [HttpGet("checkout/preview")]
    public object Preview(long? variantId, long? productId, int quantity = 1)
    {
        if (variantId == null && productId != null)
            variantId = Get(Db.ProductVariants.Where(v => v.ProductId == productId && v.Status == "ACTIVE" && v.StockQuantity > 0).OrderBy(v => v.Id).FirstOrDefault()).Id;
        var items = Lines(variantId, quantity);
        var subtotal = items.Sum(i => i.LineSubtotal);
        var fee = Rules.CalculateShippingFee(subtotal);
        var u = Get(Db.UserProfiles.Find(Uid));
        var now = Now;
        var availableCoupons = Db.Coupons.Where(c => c.Status == "ACTIVE" && c.StartDate <= now && c.EndDate >= now).ToList().Select(c =>
        {
            var reason = Reason(c, items);
            return new
            {
                c.Id,
                c.Code,
                c.Name,
                c.Description,
                endDate = DateOnly.FromDateTime(c.EndDate),
                c.DiscountType,
                c.DiscountValue,
                c.MaxDiscount,
                c.MinOrderValue,
                applicableCategoryName = c.ApplicableCategoryId is long id ? Db.Categories.Find(id)?.Name : null,
                eligible = reason == null,
                ineligibleReason = reason,
                estimatedDiscount = reason == null ? Discount(c, items) : 0
            };
        }).ToList();
        return new
        {
            buyNow = variantId != null,
            buyNowVariantId = variantId,
            buyNowQuantity = variantId.HasValue ? (int? )quantity : null,
            buyNowProductId = variantId.HasValue ? (long? )items[0].ProductId : null,
            items,
            subtotal,
            shippingFee = fee,
            grandTotal = subtotal + fee,
            recipientName = u.FullName,
            recipientPhone = u.PhoneNumber,
            addresses = Addresses.ToList(),
            availableCoupons,
            bankInfo = new
            {
                bankId = config["Bank:Id"],
                bankName = config["Bank:Name"],
                bankAccount = config["Bank:Account"],
                bankHolder = config["Bank:Holder"],
                bankMemo = "FashionShop",
                bankQrUrl = Qr(subtotal + fee, "FashionShop")
            }
        };
    }

    public record ApplyInput(string CouponCode, long? BuyNowVariantId, int? BuyNowQuantity);
    [HttpPost("checkout/apply-coupon")]
    public object Apply(ApplyInput r)
    {
        var rows = Lines(r.BuyNowVariantId, r.BuyNowQuantity ?? 1);
        var subtotal = rows.Sum(i => i.LineSubtotal);
        var fee = Rules.CalculateShippingFee(subtotal);
        var c = FindCode(r.CouponCode);
        var message = c == null ? "Mã không tồn tại" : Reason(c, rows);
        var discountAmount = message == null ? Discount(c!, rows) : 0;
        var totalAmount = subtotal + fee - discountAmount;
        return new
        {
            valid = message == null,
            message,
            subtotal,
            discountAmount,
            shippingFee = fee,
            totalAmount,
            bankQrUrl = Qr(totalAmount, "FashionShop")
        };
    }

    public record ExpectedLine(long VariantId, int Quantity, decimal UnitPrice);
    [JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
    public record PlaceInput(string RecipientName, string RecipientPhone, long? AddressId, string? NewAddress, bool SaveAsDefault, string? Note, string PaymentMethod, string? CouponCode, long? BuyNowVariantId, int? BuyNowQuantity,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] ExpectedLine[]? ExpectedItems = null,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] decimal? ExpectedTotal = null);
    [HttpPost("orders")]
    public async Task<object> Place(PlaceInput r)
    {
        Check(r.RecipientName.Trim().Length is> 0 and <= 100 && Regex.IsMatch(r.RecipientPhone, @"^\+?[0-9]{9,14}$") && r.PaymentMethod is "COD" or "BANK_TRANSFER" or "E_WALLET" && r.Note?.Length is not > 255 && r.CouponCode?.Length is not > 50);
        Check(!r.BuyNowVariantId.HasValue || r.BuyNowQuantity >= 1);
        Check(r.AddressId.HasValue == string.IsNullOrWhiteSpace(r.NewAddress));
        if (r.PaymentMethod == "BANK_TRANSFER")
            Check(!string.IsNullOrWhiteSpace(config["Bank:Account"]), "Chưa cấu hình tài khoản ngân hàng", 503);
        var key = Request.Headers["Idempotency-Key"].ToString().Trim();
        Check(key.Length <= 128);
        var hash = Convert.ToHexString(SHA256.HashData(System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(r)));
        // Chỉ thử lại giao dịch chắc chắn đã bị hủy, không gửi lại webhook.
        for (var attempt = 0; ; attempt++)
        {
            try
            {
                return await PlaceOnce(r, key, hash);
            }
            catch (Exception ex) when (ex is DbUpdateConcurrencyException ||
                ex.GetBaseException() is Npgsql.PostgresException { SqlState: "40001" or "40P01" })
            {
                if (attempt >= 2)
                    throw new Fault(409, "Tồn kho hoặc voucher vừa thay đổi. Vui lòng tải lại trang.");
                Db.ChangeTracker.Clear();
                await Task.Delay(Random.Shared.Next(20, 80), HttpContext.RequestAborted);
            }
        }
    }

    async Task<object> PlaceOnce(PlaceInput r, string key, string hash)
    {
        using var tx = Db.Database.BeginTransaction(System.Data.IsolationLevel.Serializable);
        if (key.Length > 0 && Db.Orders.SingleOrDefault(x => x.UserProfileId == Uid && x.IdempotencyKey == key) is Orders existing)
        {
            Check(existing.RequestHash == hash, "Idempotency-Key conflict", 409);
            return Placed(existing);
        }
        var rows = Lines(r.BuyNowVariantId, r.BuyNowQuantity ?? 1);
        if (r.ExpectedItems is { } expected)
            Check(expected.All(i => i != null) && expected.OrderBy(i => i.VariantId).SequenceEqual(
                rows.Select(i => new ExpectedLine(i.VariantId, i.Quantity, i.UnitPrice)).OrderBy(i => i.VariantId)),
                "Sản phẩm, số lượng hoặc giá đã thay đổi. Vui lòng kiểm tra lại giỏ hàng.", 409);
        var subtotal = rows.Sum(i => i.LineSubtotal);
        var fee = Rules.CalculateShippingFee(subtotal);
        var c = FindCode(r.CouponCode);
        if (!string.IsNullOrWhiteSpace(r.CouponCode))
        {
            Check(c != null, "Mã không tồn tại");
            if (Reason(c!, rows) is string error)
                throw new Fault(c!.UsedCount >= c.Quantity ? 409 : 400, error);
            c!.UsedCount++;
        }

        var discount = c == null ? 0 : Discount(c, rows);
        Check(r.ExpectedTotal == null || r.ExpectedTotal == subtotal + fee - discount,
            "Tổng thanh toán đã thay đổi. Vui lòng tải lại trang và kiểm tra voucher.", 409);
        string address;
        if (r.AddressId != null)
            address = Get(Addresses.SingleOrDefault(a => a.Id == r.AddressId)).Address;
        else
        {
            address = r.NewAddress!.Trim();
            Check(address.Length <= 255);
            if (r.SaveAsDefault)
                foreach (var old in Addresses)
                    old.DefaultAddress = false;
            Db.Add(new ShippingAddress { Address = address, DefaultAddress = r.SaveAsDefault || !Addresses.Any(), UserProfileId = Uid, RecipientName = r.RecipientName, RecipientPhone = r.RecipientPhone });
        }

        var o = new Orders
        {
            IdempotencyKey = key.Length > 0 ? key : null,
            RequestHash = key.Length > 0 ? hash : null,
            OrderCode = "FS" + Convert.ToHexString(RandomNumberGenerator.GetBytes(8)),
            UserProfileId = Uid,
            CouponId = c?.Id,
            Status = "PENDING",
            PaymentStatus = "UNPAID",
            PaymentMethod = r.PaymentMethod,
            RecipientName = r.RecipientName,
            RecipientPhone = r.RecipientPhone,
            ShippingAddress = address,
            Subtotal = subtotal,
            DiscountAmount = discount,
            ShippingFee = fee,
            TotalAmount = subtotal + fee - discount,
            CreatedAt = Now,
            Note = r.Note
        };
        Db.Add(o);
        Db.SaveChanges();
        foreach (var i in rows)
        {
            lifecycle.Stock(i.Variant, -i.Quantity, o.Id);
            Db.OrderItems.Add(new() { OrderId = o.Id, VariantId = i.VariantId, ProductName = i.ProductName, Size = i.Size, Color = i.Color, Quantity = i.Quantity, UnitPrice = i.UnitPrice });
        }

        if (!r.BuyNowVariantId.HasValue)
        {
            var purchasedIds = rows.Select(i => i.CartItemId).ToArray();
            CartRows.Where(i => purchasedIds.Contains(i.Id)).ExecuteDelete();
        }
        Db.SaveChanges();
        tx.Commit();
        await notifier.Notify(o, "ORDER_CREATED");
        return Placed(o);
    }

    object Placed(Orders o)
    {
        return StatusCode(201, new { orderId = o.Id, o.OrderCode, o.Status, o.PaymentMethod, o.PaymentStatus, o.Subtotal, o.DiscountAmount, o.ShippingFee, o.TotalAmount, paymentRedirectUrl = o.PaymentMethod == "E_WALLET" ? "/checkout/payment/" + o.Id : null, bankQrUrl = o.PaymentMethod == "BANK_TRANSFER" ? Qr(o.TotalAmount, o.OrderCode) : null });
    }

}
