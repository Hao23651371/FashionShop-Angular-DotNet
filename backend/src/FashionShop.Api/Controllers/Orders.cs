using Microsoft.AspNetCore.Authorization;
using static FashionShop.Application.CheckoutService;

public sealed partial class CheckoutController
{
    const string Staff = "STAFF,ADMIN";

    [HttpGet("orders/{id}")]
    public object One(long id) => service.One(id);

    [HttpGet("orders")]
    public object List(string status = "all") => service.List(status);

    [Authorize(Roles = Staff), HttpGet("admin/orders")]
    public object AdminList(string status = "all", string? keyword = null, string? q = null,
        string? payment = null, DateOnly? from = null, DateOnly? to = null) => service.AdminList(status, keyword, q, payment, from, to);

    [HttpPost("orders/{id}/cancel")]
    public Task<object> CustomerCancel(long id, CancelInput? r) => service.CustomerCancel(id, r);

    [HttpGet("checkout/payment/{orderId}")]
    public Task<object> Gateway(long orderId) => service.Gateway(orderId);

    [HttpPost("checkout/payment/{orderId}/success")]
    public Task<object> Success(long orderId) => service.Success(orderId);

    [HttpPost("checkout/payment/{orderId}/fail")]
    public Task<object> Fail(long orderId) => service.Fail(orderId);

    [Authorize(Roles = Staff), HttpGet("admin/orders/{id}")]
    public object AdminOne(long id) => service.AdminOne(id);

    [Authorize(Roles = Staff), HttpPatch("admin/orders/{id}/status")]
    public Task<object> UpdateStatus(long id, StatusInput r) => service.UpdateStatus(id, r);

    [Authorize(Roles = Staff), HttpPost("admin/orders/{id}/mark-bank-paid")]
    public Task<object> Bank(long id) => service.Bank(id);

    [Authorize(Roles = Staff), HttpPost("admin/orders/{id}/mark-cod-paid")]
    public Task<object> Cod(long id) => service.Cod(id);

    [Authorize(Roles = Staff), HttpPost("admin/dashboard/quick-confirm/{id}")]
    public Task<object> Confirm(long id) => service.Confirm(id);

    [Authorize(Roles = Staff), HttpPost("admin/dashboard/quick-cancel/{id}")]
    public Task<object> QuickCancel(long id, CancelInput? input) => service.QuickCancel(id, input);

    [Authorize(Roles = Staff), HttpPost("admin/dashboard/quick-confirm-all")]
    public Task<object> ConfirmAll() => service.ConfirmAll();
}
