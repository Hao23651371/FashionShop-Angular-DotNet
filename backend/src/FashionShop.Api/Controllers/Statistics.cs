using Microsoft.AspNetCore.Authorization;
using static FashionShop.Application.CatalogService;

public sealed partial class CatalogController
{
    [Authorize(Roles = Staff), HttpGet("admin/statistics")]
    public object Statistics(DateOnly? startDate, DateOnly? endDate) => service.Statistics(startDate, endDate);

    [Authorize(Roles = Staff), HttpGet("admin/statistics/export")]
    public object Export(DateOnly? startDate, DateOnly? endDate) => FileResult(service.Export(startDate, endDate));
}
