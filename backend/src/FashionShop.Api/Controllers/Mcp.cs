using Microsoft.AspNetCore.Authorization;
using static FashionShop.Application.CatalogService;

public sealed partial class CatalogController
{
    [HttpGet("mcp/low-stock")]
    public object LowStock(int threshold = 5)
    {
        ServiceKey("MCP_READ");
        return service.LowStock(threshold);
    }

    [HttpGet("mcp/revenue-summary")]
    public object RevenueSummary(int days = 7)
    {
        ServiceKey("MCP_READ");
        return service.RevenueSummary(days);
    }

    [HttpPost("mcp/coupons")]
    public object PromoCode(Promo r)
    {
        ServiceKey("MCP_COUPON_WRITE");
        return StatusCode(201, service.PromoCode(r));
    }

    [HttpGet("mcp/products/search")]
    public object McpSearch(string keyword = "", string status = "ALL", int limit = 10)
    {
        ServiceKey("MCP_READ");
        return service.McpSearch(keyword, status, limit);
    }

    [HttpGet("mcp/products/latest")]
    public object McpLatest(int? days, string status = "ALL", int limit = 10)
    {
        ServiceKey("MCP_READ");
        return service.McpLatest(days, status, limit);
    }

    [HttpGet("mcp/stock-history")]
    public object McpHistory(int days = 30, string type = "IMPORT_AND_AUDIT", string keyword = "", int limit = 20)
    {
        ServiceKey("MCP_READ");
        return service.McpHistory(days, type, keyword, limit);
    }

    [HttpGet("mcp/recent-sales")]
    public object Sales(int days = 30, int limit = 20, string status = "EXCLUDE_CANCELLED")
    {
        ServiceKey("MCP_READ");
        return service.Sales(days, limit, status);
    }
}
