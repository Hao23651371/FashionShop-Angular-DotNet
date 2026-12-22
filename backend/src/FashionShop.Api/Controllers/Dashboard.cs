using Microsoft.AspNetCore.Authorization;
using static FashionShop.Application.CatalogService;

public sealed partial class CatalogController
{
    [Authorize(Roles = Staff), HttpPut("admin/dashboard/target")]
    public object Target(TargetInput r) => service.Target(r);

    [Authorize(Roles = Staff), HttpGet("admin/dashboard")]
    public object Dashboard(DateOnly? date, int? month, int? year) => service.Dashboard(date, month, year);
}
