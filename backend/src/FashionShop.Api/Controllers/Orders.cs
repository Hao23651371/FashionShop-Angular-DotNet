using Microsoft.AspNetCore.Authorization;

public sealed partial class CheckoutController
{
    const string Staff = "STAFF,ADMIN";
    Orders Owned(long id)
    {
        var o = Get(Db.Orders.Find(id));
        Check(o.UserProfileId == Uid, "Không có quyền", 403);
        return o;
    }

    object Detail(Orders o)
    {
        var items = (
            from i in Db.OrderItems
            join v in Db.ProductVariants on i.VariantId equals v.Id
            join p in Db.Products on v.ProductId equals p.Id
            where i.OrderId == o.Id
            select new
            {
                i.Id,
                i.VariantId,
                productId = p.Id,
                i.ProductName,
                p.ImageUrl,
                i.Size,
                i.Color,
                i.UnitPrice,
                i.Quantity,
                lineSubtotal = i.UnitPrice * i.Quantity
            }

        ).ToList();
        return new
        {
            o.Id,
            o.OrderCode,
            o.Status,
            o.Subtotal,
            o.DiscountAmount,
            o.ShippingFee,
            o.TotalAmount,
            couponCode = o.CouponId is long cid ? Db.Coupons.Find(cid)?.Code : null,
            o.CancelReason,
            createdAt = o.CreatedAt.Local(),
            completedAt = o.CompletedAt?.Local(),
            cancelledAt = o.CancelledAt?.Local(),
            o.RecipientName,
            o.RecipientPhone,
            o.ShippingAddress,
            o.Note,
            o.PaymentMethod,
            o.PaymentStatus,
            paidAt = o.PaidAt?.Local(),
            canCancel = o.Status == "PENDING",
            bankQrUrl = o.PaymentMethod == "BANK_TRANSFER" ? Qr(o.TotalAmount, o.OrderCode) : null,
            items
        };
    }

    [HttpGet("orders/{id}")]
    public object One(long id) => Detail(Owned(id));
    [HttpGet("orders")]
    public object List(string status = "all") => ListOrders(Db.Orders.Where(o => o.UserProfileId == Uid), status);
    [Authorize(Roles = Staff), HttpGet("admin/orders")]
    public object AdminList(string status = "all", string? keyword = null, string? q = null,
        string? payment = null, DateOnly? from = null, DateOnly? to = null)
    {
        Check(from == null || to == null || from <= to, "Khoảng ngày không hợp lệ");
        var query = Db.Orders.AsQueryable();
        if (!string.IsNullOrWhiteSpace(payment) && payment != "ALL")
            query = query.Where(o => o.PaymentMethod == payment);
        // Web filters use the shop's local calendar (UTC+7), including the whole end date.
        if (from.HasValue)
        {
            Check(from.Value.Year > 1, "Ngày bắt đầu không hợp lệ");
            var start = from.Value.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc).AddHours(-7);
            query = query.Where(o => o.CreatedAt >= start);
        }
        if (to.HasValue)
        {
            Check(to.Value.Year < 9999, "Ngày kết thúc không hợp lệ");
            var end = to.Value.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc).AddHours(-7);
            query = query.Where(o => o.CreatedAt < end);
        }
        return ListOrders(query, status, keyword ?? q, groupPending: status.Equals("awaiting", StringComparison.OrdinalIgnoreCase));
    }

    object ListOrders(IQueryable<Orders> query, string status, string? keyword = null, bool groupPending = false)
    {
        var rows = query.OrderByDescending(o => o.Id).ToList();
        string Tab(Orders o) => o.Status switch
        {
            "PROCESSING" => "confirmed",
            "DELIVERED" => "completed",
            _ => o.Status.ToLowerInvariant()};
        var counts = new[]
        {
            "pending",
            "confirmed",
            "shipping",
            "completed",
            "cancelled"
        }.ToDictionary(t => t, t => rows.Count(o => Tab(o) == t));
        counts["all"] = rows.Count;
        var currentTab = status.ToLowerInvariant();
        var orders = rows.Where(o => (currentTab == "all" || Tab(o) == currentTab || (groupPending && (Tab(o) is "pending" or "confirmed"))) && (string.IsNullOrEmpty(keyword) || (o.OrderCode + " " + o.RecipientName + " " + o.RecipientPhone).Contains(keyword, StringComparison.OrdinalIgnoreCase))).Select(Detail).ToList();
        return new
        {
            orders,
            counts,
            tabCounts = counts,
            currentTab,
            totalCount = rows.Count
        };
    }

    public record CancelInput(string? Reason);
    [HttpPost("orders/{id}/cancel")]
    public async Task<object> CustomerCancel(long id, CancelInput? r)
    {
        var o = Owned(id);
        Check(o.Status == "PENDING");
        lifecycle.Cancel(o, r?.Reason ?? "Khách hàng tự hủy đơn", null);
        Db.SaveChanges();
        await lifecycle.Notify(o);
        return Detail(o);
    }

    static void Pay(Orders o)
    {
        if (o.PaymentStatus != "PAID")
        {
            o.PaidAt = Now;
            o.PaymentStatus = "PAID";
        }

        if (o.Status == "PENDING" && o.PaymentMethod != "COD")
            o.Status = "CONFIRMED";
    }

    [HttpGet("checkout/payment/{orderId}")]
    public Task<object> Gateway(long orderId) => Wallet(orderId, null);
    [HttpPost("checkout/payment/{orderId}/success")]
    public Task<object> Success(long orderId) => Wallet(orderId, true);
    [HttpPost("checkout/payment/{orderId}/fail")]
    public Task<object> Fail(long orderId) => Wallet(orderId, false);
    async Task<object> Wallet(long id, bool? success)
    {
        var o = Owned(id);
        Check(o.Status == "PENDING" && o.PaymentStatus == "UNPAID" && o.PaymentMethod == "E_WALLET");
        var remainingSeconds = (int)Math.Ceiling((o.CreatedAt + OrderLifecycle.WalletLifetime - Now).TotalSeconds);
        if (remainingSeconds <= 0 || success == false)
            lifecycle.Cancel(o, remainingSeconds <= 0 ? "Hết hạn thanh toán ví" : "Thanh toán ví thất bại", null);
        else if (success == true)
            Pay(o);
        else
            return new
            {
                orderId = o.Id,
                o.OrderCode,
                o.TotalAmount,
                remainingSeconds,
                expireMinutes = 10,
                o.Status,
                o.PaymentStatus
            };
        Db.SaveChanges();
        await lifecycle.Notify(o);
        Check(remainingSeconds > 0, "Đã hết hạn thanh toán");
        return Detail(o);
    }

    [Authorize(Roles = Staff), HttpGet("admin/orders/{id}")]
    public object AdminOne(long id)
    {
        var o = Get(Db.Orders.Find(id));
        var customerEmail = (
            from u in Db.UserProfiles
            join a in Db.Accounts on u.AccountId equals a.Id
            where u.Id == o.UserProfileId
            select a.Email).FirstOrDefault();
        bool allowed = !OrderLifecycle.WaitingForWallet(o);
        bool unpaid = o.PaymentStatus == "UNPAID" && o.Status != "CANCELLED";
        return new
        {
            order = Detail(o),
            customerEmail,
            actions = new
            {
                canConfirm = allowed && o.Status == "PENDING",
                canShip = allowed && o.Status == "CONFIRMED",
                canComplete = allowed && o.Status == "SHIPPING",
                canCancel = o.Status is "PENDING" or "CONFIRMED",
                canMarkBankPaid = unpaid && o.PaymentMethod == "BANK_TRANSFER",
                canMarkCodPaid = unpaid && o.PaymentMethod == "COD"
            }
        };
    }

    public record StatusInput(string Status, string? CancelReason = null);
    [Authorize(Roles = Staff), HttpPatch("admin/orders/{id}/status")]
    public async Task<object> UpdateStatus(long id, StatusInput r)
    {
        var o = Get(Db.Orders.Find(id));
        if (r.Status == o.Status)
            return AdminOne(id);
        if (r.Status == "CANCELLED")
            lifecycle.Cancel(o, r.CancelReason, null);
        else
        {
            Check(!OrderLifecycle.WaitingForWallet(o), "Đơn ví đang chờ thanh toán", 409);
            Check((o.Status, r.Status)is ("PENDING", "CONFIRMED") or ("CONFIRMED", "SHIPPING") or ("SHIPPING", "COMPLETED"), "Sai thứ tự trạng thái");
            o.Status = r.Status;
            if (o.Status == "COMPLETED")
            {
                o.CompletedAt = Now;
                Pay(o);
            }
        }

        Db.SaveChanges();
        await lifecycle.Notify(o);
        return AdminOne(id);
    }

    [Authorize(Roles = Staff), HttpPost("admin/orders/{id}/mark-bank-paid")]
    public Task<object> Bank(long id) => Mark(id, "BANK_TRANSFER");
    [Authorize(Roles = Staff), HttpPost("admin/orders/{id}/mark-cod-paid")]
    public Task<object> Cod(long id) => Mark(id, "COD");
    async Task<object> Mark(long id, string method)
    {
        var o = Get(Db.Orders.Find(id));
        Check(o.PaymentMethod == method && o.Status != "CANCELLED");
        Pay(o);
        Db.SaveChanges();
        await lifecycle.Notify(o);
        return AdminOne(id);
    }

    [Authorize(Roles = Staff), HttpPost("admin/dashboard/quick-confirm/{id}")]
    public async Task<object> Confirm(long id)
    {
        var o = Get(Db.Orders.Find(id));
        Check(o.Status == "PENDING");
        Check(!OrderLifecycle.WaitingForWallet(o), "Đơn ví đang chờ thanh toán", 409);
        o.Status = "CONFIRMED";
        Db.SaveChanges();
        await lifecycle.Notify(o);
        return Done();
    }

    [Authorize(Roles = Staff), HttpPost("admin/dashboard/quick-cancel/{id}")]
    public async Task<object> QuickCancel(long id, CancelInput? input)
    {
        var o = Get(Db.Orders.Find(id));
        lifecycle.Cancel(o, input?.Reason ?? "Admin", null);
        Db.SaveChanges();
        await lifecycle.Notify(o);
        return Done();
    }

    [Authorize(Roles = Staff), HttpPost("admin/dashboard/quick-confirm-all")]
    public async Task<object> ConfirmAll()
    {
        var rows = Db.Orders.Where(o => o.Status == "PENDING" &&
            (o.PaymentMethod != "E_WALLET" || o.PaymentStatus == "PAID")).ToList();
        foreach (var o in rows)
            o.Status = "CONFIRMED";
        Db.SaveChanges();
        foreach (var order in rows)
            await lifecycle.Notify(order);

        return new
        {
            count = rows.Count,
            message = $"Đã xác nhận {rows.Count} đơn đủ điều kiện"
        };
    }
}
