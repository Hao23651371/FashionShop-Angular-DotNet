using Microsoft.AspNetCore.Authorization;
using static FashionShop.Application.CatalogService;

public sealed partial class CatalogController
{
    [Authorize(Roles = Staff), HttpGet("admin/settings")]
    public object Settings() => service.Settings();

    [Authorize(Roles = Staff), HttpGet("admin/coupons")]
    public object Coupons(string? keyword, string? status) => service.Coupons(keyword, status);

    [Authorize(Roles = Staff), HttpPost("admin/coupons")]
    public object CreateCoupon(CouponInput r) => StatusCode(201, service.CreateCoupon(r));

    [Authorize(Roles = Staff), HttpPut("admin/coupons/{id}")]
    public object EditCoupon(long id, CouponInput r) => service.EditCoupon(id, r);

    [Authorize(Roles = Staff), HttpPatch("admin/coupons/{id}/toggle-status")]
    public object ToggleCoupon(long id) => service.ToggleCoupon(id);

    [Authorize(Roles = Staff), HttpDelete("admin/coupons/{id}")]
    public object DeleteCoupon(long id) => service.DeleteCoupon(id);

    [Authorize(Roles = Staff), HttpGet("admin/coupons/export")]
    public object ExportCoupons() => FileResult(service.ExportCoupons());
}
