using FashionShop.Domain;

namespace FashionShop.Application;

public sealed partial class CheckoutService
{
    Orders Owned(long id)
    {
        var o = Get(Data.Find<Orders>(id));
        Check(o.UserProfileId == Uid, "Không có quyền", 403);
        return o;
    }

    object Detail(Orders o)
    {
        var items = Data.OrderDetailItems(o.Id);
        return new
        {
            o.Id,
            o.OrderCode,
            o.Status,
            o.Subtotal,
            o.DiscountAmount,
            o.ShippingFee,
            o.TotalAmount,
            couponCode = o.CouponId is long cid ? Data.Find<Coupon>(cid)?.Code : null,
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

    public object One(long id) => Detail(Owned(id));
    public object List(string status = "all") => ListOrders(Data.UserOrders(Uid), status);

    public object AdminList(string status = "all", string? keyword = null, string? q = null,
        string? payment = null, DateOnly? from = null, DateOnly? to = null)
    {
        Check(from == null || to == null || from <= to, "Khoảng ngày không hợp lệ");
        DateTime? start = null, end = null;
        // Web filters use the shop's local calendar (UTC+7), including the whole end date.
        if (from.HasValue)
        {
            Check(from.Value.Year > 1, "Ngày bắt đầu không hợp lệ");
            start = from.Value.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc).AddHours(-7);
        }
        if (to.HasValue)
        {
            Check(to.Value.Year < 9999, "Ngày kết thúc không hợp lệ");
            end = to.Value.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc).AddHours(-7);
        }
        var query = Data.AdminOrders(payment, start, end);
        return ListOrders(query, status, keyword ?? q, groupPending: status.Equals("awaiting", StringComparison.OrdinalIgnoreCase));
    }

    object ListOrders(List<Orders> rows, string status, string? keyword = null, bool groupPending = false)
    {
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
    public async Task<object> CustomerCancel(long id, CancelInput? r)
    {
        var o = Owned(id);
        Check(o.Status == "PENDING");
        lifecycle.Cancel(o, r?.Reason ?? "Khách hàng tự hủy đơn", null);
        Data.SaveChanges();
        await notifier.Notify(o);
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

    public Task<object> Gateway(long orderId) => Wallet(orderId, null);
    public Task<object> Success(long orderId) => Wallet(orderId, true);
    public Task<object> Fail(long orderId) => Wallet(orderId, false);
    async Task<object> Wallet(long id, bool? success)
    {
        var o = Owned(id);
        Check(o.Status == "PENDING" && o.PaymentStatus == "UNPAID" && o.PaymentMethod == "E_WALLET");
        var remainingSeconds = (int)Math.Ceiling((o.CreatedAt + OrderRules.WalletLifetime - Now).TotalSeconds);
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
        Data.SaveChanges();
        await notifier.Notify(o);
        Check(remainingSeconds > 0, "Đã hết hạn thanh toán");
        return Detail(o);
    }

    public object AdminOne(long id)
    {
        var o = Get(Data.Find<Orders>(id));
        var customerEmail = Data.CustomerEmail(o.UserProfileId);
        bool allowed = !OrderRules.WaitingForWallet(o);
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

    public async Task<object> UpdateStatus(long id, StatusInput r)
    {
        var o = Get(Data.Find<Orders>(id));
        if (r.Status == o.Status)
            return AdminOne(id);
        if (r.Status == "CANCELLED")
            lifecycle.Cancel(o, r.CancelReason, null);
        else
        {
            Check(!OrderRules.WaitingForWallet(o), "Đơn ví đang chờ thanh toán", 409);
            Check((o.Status, r.Status)is ("PENDING", "CONFIRMED") or ("CONFIRMED", "SHIPPING") or ("SHIPPING", "COMPLETED"), "Sai thứ tự trạng thái");
            o.Status = r.Status;
            if (o.Status == "COMPLETED")
            {
                o.CompletedAt = Now;
                Pay(o);
            }
        }

        Data.SaveChanges();
        await notifier.Notify(o);
        return AdminOne(id);
    }

    public Task<object> Bank(long id) => Mark(id, "BANK_TRANSFER");

    public Task<object> Cod(long id) => Mark(id, "COD");
    async Task<object> Mark(long id, string method)
    {
        var o = Get(Data.Find<Orders>(id));
        Check(o.PaymentMethod == method && o.Status != "CANCELLED");
        Pay(o);
        Data.SaveChanges();
        await notifier.Notify(o);
        return AdminOne(id);
    }

    public async Task<object> Confirm(long id)
    {
        var o = Get(Data.Find<Orders>(id));
        Check(o.Status == "PENDING");
        Check(!OrderRules.WaitingForWallet(o), "Đơn ví đang chờ thanh toán", 409);
        o.Status = "CONFIRMED";
        Data.SaveChanges();
        await notifier.Notify(o);
        return Done();
    }

    public async Task<object> QuickCancel(long id, CancelInput? input)
    {
        var o = Get(Data.Find<Orders>(id));
        lifecycle.Cancel(o, input?.Reason ?? "Admin", null);
        Data.SaveChanges();
        await notifier.Notify(o);
        return Done();
    }

    public async Task<object> ConfirmAll()
    {
        var rows = Data.ConfirmableOrders();
        foreach (var o in rows)
            o.Status = "CONFIRMED";
        Data.SaveChanges();
        foreach (var order in rows)
            await notifier.Notify(order);

        return new
        {
            count = rows.Count,
            message = $"Đã xác nhận {rows.Count} đơn đủ điều kiện"
        };
    }
}
