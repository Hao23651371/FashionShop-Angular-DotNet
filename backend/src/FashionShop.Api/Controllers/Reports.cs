using Microsoft.AspNetCore.Authorization;
using static FashionShop.Application.CatalogService;

public sealed partial class CatalogController
{
    [HttpGet("reports/daily-sales")]
    public object Daily(DateOnly? date)
    {
        ServiceKey("N8N_REPORTS");
        return service.Daily(date);
    }

    [HttpPost("reports/ai-analysis")]
    public Task<object> Analysis(ReportInput r)
    {
        ServiceKey("N8N_REPORTS");
        return service.Analysis(r);
    }

    [HttpGet("reports/daily-pdf")]
    public async Task<object> Inline(DateOnly? date, string? aiAnalysis)
    {
        ServiceKey("N8N_REPORTS");
        return FileResult(await service.Inline(date, aiAnalysis));
    }

    [HttpPost("reports/daily-pdf")]
    public async Task<object> Download(ReportInput r)
    {
        ServiceKey("N8N_REPORTS");
        return FileResult(await service.Download(r));
    }
}
