global using FashionShop.Domain;
global using FashionShop.Infrastructure;
global using FashionShop.Application;
global using Microsoft.EntityFrameworkCore;
global using Microsoft.AspNetCore.Mvc;
global using System.Security.Cryptography;
global using System.Text;
global using System.Text.RegularExpressions;
global using Microsoft.IdentityModel.Tokens;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.RateLimiting;
using System.Threading.RateLimiting;

var b = WebApplication.CreateBuilder(args);
var dev = b.Environment.IsDevelopment();
// Chỉ đọc khóa chatbot trên máy phát triển. Biến môi trường vẫn được ưu tiên.
if (dev)
{
    var local = Path.GetFullPath(Path.Combine(b.Environment.ContentRootPath, "../../.local/chat.local.json"));
    if (File.Exists(local))
        b.Configuration.AddJsonFile(local, optional: true, reloadOnChange: false).AddEnvironmentVariables().AddCommandLine(args);
    // Khóa MCP chỉ dành cho máy phát triển, tách quyền đọc và tạo voucher.
    var mcpLocal = Path.GetFullPath(Path.Combine(b.Environment.ContentRootPath, "../../.local/mcp.local.json"));
    if (File.Exists(mcpLocal))
        b.Configuration.AddJsonFile(mcpLocal, optional: true, reloadOnChange: true).AddEnvironmentVariables().AddCommandLine(args);
}
var key = b.Configuration["Jwt:Key"] ?? (dev ? Convert.ToHexString(RandomNumberGenerator.GetBytes(32)) : "");
if (Encoding.UTF8.GetByteCount(key) < 32)
    throw new InvalidOperationException("Set Jwt__Key (>=32 bytes)");
var signing = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key));
b.Services.AddSingleton(signing);
b.Services.AddMemoryCache();
b.Services.AddOpenApi();
b.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = 429;
    o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(ctx =>
    {
        var path = ctx.Request.Path;
        if (!path.StartsWithSegments("/api/v1/auth") && !path.StartsWithSegments("/api/v1/chatbot"))
            return RateLimitPartition.GetNoLimiter("other");
        var key = ctx.Connection.RemoteIpAddress?.ToString() + ":" + path.Value?.ToLowerInvariant();
        return RateLimitPartition.GetFixedWindowLimiter(key, _ => new FixedWindowRateLimiterOptions { PermitLimit = path.Value!.Contains("otp", StringComparison.OrdinalIgnoreCase) ? 5 : 30, Window = TimeSpan.FromMinutes(1) });
    });
});
if (OperatingSystem.IsWindows())
    PdfSharp.Fonts.GlobalFontSettings.UseWindowsFontsUnderWindows = true;
b.Services.AddHttpClient();
b.Services.AddScoped<OrderLifecycle>();
b.Services.AddHostedService<WalletExpiryWorker>();
b.Services.AddSingleton<ProductIndexWorker>();
b.Services.AddHostedService(sp => sp.GetRequiredService<ProductIndexWorker>());
b.Services.AddDbContext<Shop>(o => o.UseNpgsql(b.Configuration.GetConnectionString("Shop") ?? "Host=localhost;Database=fashionshop;Username=postgres;Timeout=2"));
b.Services.AddAuthentication("Bearer").AddJwtBearer(o =>
{
    o.MapInboundClaims = false;
    o.TokenValidationParameters = new()
    {
        ValidIssuer = "FashionShop",
        ValidAudience = "Angular",
        IssuerSigningKey = signing,
        ValidateIssuerSigningKey = true,
        ValidateLifetime = true,
        ClockSkew = TimeSpan.Zero,
        RoleClaimType = "role",
        ValidAlgorithms = [SecurityAlgorithms.HmacSha256]
    };
    o.Events = new JwtBearerEvents
    {
        OnTokenValidated = async ctx =>
        {
            var claims = ctx.Principal!;
            var id = long.Parse(claims.FindFirst("sub")!.Value);
            var role = claims.FindFirst("role")!.Value;
            var db = ctx.HttpContext.RequestServices.GetRequiredService<Shop>();
            var account = await db.Accounts.FindAsync(id);
            if (account?.Status == "BANNED")
                throw new Fault(403, "Tài khoản bị khóa");
            if (account == null || account.Role != role)
                ctx.Fail("Invalid account");
        }
    };
});
b.Services.AddAuthorization();
b.Services.AddControllers().ConfigureApiBehaviorOptions(o => o.InvalidModelStateResponseFactory = c => new BadRequestObjectResult(new { code = "VALIDATION_ERROR", message = "Dữ liệu chưa hợp lệ", errors = c.ModelState.Where(x => x.Value!.Errors.Count > 0).ToDictionary(x => x.Key, x => x.Value!.Errors.Select(e => e.ErrorMessage)), traceId = c.HttpContext.TraceIdentifier }));
var app = b.Build();
if (b.Configuration.GetValue<bool>("InitializeDatabase"))
{
    using var scope = app.Services.CreateScope();
    var shop = scope.ServiceProvider.GetRequiredService<Shop>();
    await shop.Database.EnsureCreatedAsync();
    if (b.Configuration["Bootstrap:Email"] is { Length: > 0 } email && b.Configuration["Bootstrap:Password"] is { Length: >= 12 } password && !shop.Accounts.Any())
    {
        using var tx = shop.Database.BeginTransaction();
        var admin = new Account
        {
            Email = email.Trim().ToLowerInvariant(),
            Password = BCrypt.Net.BCrypt.HashPassword(password),
            Role = "ADMIN",
            Status = "ACTIVE",
            EmailVerified = true,
            CreatedAt = DateTime.UtcNow
        };
        shop.Add(admin);
        shop.SaveChanges();
        shop.Add(new UserProfile { AccountId = admin.Id, FullName = "Admin" });
        shop.SaveChanges();
        tx.Commit();
    }
}

app.Use(async (c, next) =>
{
    try
    {
        await next();
    }
    catch (Exception ex)when (!c.Response.HasStarted)
    {
        var status = ex switch
        {
            Fault f => f.Status,
            DbUpdateConcurrencyException => 409,
            DbUpdateException { InnerException: Npgsql.PostgresException { SqlState: "23505" or "40001" or "40P01" } } => 409,
            Npgsql.PostgresException { SqlState: "40001" or "40P01" } => 409,
            Npgsql.NpgsqlException or TimeoutException or HttpRequestException or TaskCanceledException => 503,
            _ => 500
        };
        if (status >= 500)
            app.Logger.LogError("Request {Trace} failed ({Type})", c.TraceIdentifier, ex.GetType().Name);
        c.Response.StatusCode = status;
        await c.Response.WriteAsJsonAsync(new { code = status switch
        {
            400 => "VALIDATION_ERROR",
            401 => "UNAUTHORIZED",
            403 => "FORBIDDEN",
            404 => "NOT_FOUND",
            409 => "CONFLICT",
            503 => "SERVICE_UNAVAILABLE",
            _ => "INTERNAL_ERROR"
        }, message = ex is Fault err ? err.Message : status == 409 ? "Dữ liệu bị trùng hoặc vừa thay đổi" : "Không thể xử lý yêu cầu", errors = (ex as Fault)?.Errors, traceId = c.TraceIdentifier });
    }
});
app.UseStatusCodePages(async s =>
{
    var c = s.HttpContext;
    await c.Response.WriteAsJsonAsync(new { code = c.Response.StatusCode switch
    {
        401 => "UNAUTHORIZED",
        403 => "FORBIDDEN",
        _ => "HTTP_ERROR"
    }, message = "Yêu cầu bị từ chối", traceId = c.TraceIdentifier });
});
app.UseRateLimiter();
if (dev) app.MapOpenApi();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.Run();
[ApiController, Route("api/v1")]
public abstract class ShopController(Shop db) : ControllerBase
{
    protected Shop Db => db;
    protected long Uid => long.Parse(User.FindFirst("profileId")?.Value ?? "0");
    protected long Aid => long.Parse(User.FindFirst("sub")?.Value ?? "0");
    protected static DateTime Now => DateTime.UtcNow;

    protected static T Get<T>(T? value)
        where T : class => value ?? throw new Fault(404, "Không tìm thấy dữ liệu");
    protected static void Check(bool ok, string message = "Dữ liệu chưa hợp lệ", int status = 400)
    {
        if (!ok)
            throw new Fault(status, message);
    }

    protected object Page<T>(IEnumerable<T> rows, int size = 10)
    {
        var page = int.TryParse(Request.Query["page"], out var p) ? Math.Max(1, p) : 1;
        var pageSize = int.TryParse(Request.Query["pageSize"], out var n) ? Math.Clamp(n, 1, 50) : size;
        var list = rows.ToList();
        return new
        {
            items = list.Skip((int)Math.Min(int.MaxValue, (page - 1L) * pageSize)).Take(pageSize),
            page,
            pageSize,
            totalItems = list.Count,
            totalPages = (list.Count + pageSize - 1) / pageSize
        };
    }

    protected IQueryable<Product> Visible => Db.Products.Where(p => p.Status == "ACTIVE" && Db.Categories.Any(c => c.Id == p.CategoryId && c.Status == "VISIBLE"));
    // Dùng cùng điều kiện cho số đếm, giỏ hàng và thanh toán. Vẫn hiển thị món tạm hết hàng.
    protected IQueryable<CartItem> VisibleCart => Db.CartItems.Where(i => i.UserProfileId == Uid &&
        Db.ProductVariants.Any(v => v.Id == i.VariantId && v.Status == "ACTIVE" &&
            Visible.Any(p => p.Id == v.ProductId)));
    protected IQueryable<ShippingAddress> Addresses => Db.Addresses.Where(a => a.UserProfileId == Uid).OrderByDescending(a => a.DefaultAddress).ThenByDescending(a => a.Id);

    protected static object Done(string message = "Thành công") => new
    {
        success = true,
        message
    };
}
