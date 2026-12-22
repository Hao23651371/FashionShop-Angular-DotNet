using Microsoft.AspNetCore.Authorization;
using static FashionShop.Application.CatalogService;

public sealed partial class CatalogController
{
    [HttpGet("admin/inventory"), Authorize(Roles = Staff)]
    public object Inventory(string? keyword, long? categoryId, string stockStatus = "ALL") => service.Inventory(keyword, categoryId, stockStatus);

    [HttpPost("admin/inventory/import"), Authorize(Roles = Staff)]
    public object Import(Receipt r) => StatusCode(201, service.Import(r));

    [HttpPost("admin/inventory/audit"), Authorize(Roles = Staff)]
    public object Audit(Receipt r) => StatusCode(201, service.Audit(r));

    [Authorize(Roles = Staff), HttpGet("admin/inventory/history")]
    public object History(string? keyword, DateOnly? startDate, DateOnly? endDate, string movementType = "ALL", string performer = "ALL") => service.History(keyword, startDate, endDate, movementType, performer);

    [Authorize(Roles = Staff), HttpGet("admin/inventory/variants/{variantId}/history")]
    public object VariantHistory(long variantId) => service.VariantHistory(variantId);
}
