using Microsoft.AspNetCore.Authorization;
using static FashionShop.Application.AuthService;

public sealed class AuthController(AuthService service, IConfiguration config, IWebHostEnvironment env) : ShopController
{
    [HttpGet("health")]
    public async Task<IActionResult> Health()
    {
        var result = await service.Health();
        return StatusCode(result.Connected ? 200 : 503, result.Body);
    }

    [HttpGet("auth/me")]
    public object Me() => RenderAuth(service.Me());

    [HttpPost("auth/login")]
    public object Login(Credentials r) => RenderAuth(service.Login(r));

    [HttpPost("auth/token/refresh")]
    public object Refresh() => RenderAuth(service.Refresh(RefreshToken()));

    [HttpPost("auth/token/logout")]
    public object Logout() => RenderAuth(service.Logout(RefreshToken()));

    [HttpPost("auth/register/send-otp")]
    public async Task<object> Register(Registration r) => RenderAuth(await service.Register(r));

    [HttpPost("auth/register/resend-otp")]
    public async Task<object> Resend(EmailInput r) => RenderAuth(await service.Resend(r));

    [HttpPost("auth/register/verify-otp")]
    public object Verify(Verification r) => RenderAuth(service.Verify(r));

    [HttpPost("auth/forgot-password/send-otp")]
    public async Task<object> Recover(Recovery r) => RenderAuth(await service.Recover(r));

    [HttpPost("auth/forgot-password/resend-otp")]
    public async Task<object> Again(EmailInput r) => RenderAuth(await service.Again(r));

    [HttpPost("auth/forgot-password/verify-otp")]
    public object VerifyRecovery(Verification r) => RenderAuth(service.VerifyRecovery(r));

    [HttpPost("auth/forgot-password/reset")]
    public object Reset(ResetInput r) => RenderAuth(service.Reset(r));


    const string Cookie = "fs_refresh_token";
    string? RefreshToken()
    {
        var origin = config["FrontendOrigin"] ?? (env.IsDevelopment() ? "http://localhost:4200" : "");
        if (!(origin.Length > 0 && Request.Headers.Origin.ToString() == origin &&
            Request.Headers["Sec-Fetch-Site"] != "cross-site" && Request.Headers["X-Requested-With"] == "XMLHttpRequest"))
            throw new Fault(403, "CSRF");
        return Request.Cookies[Cookie];
    }

    object RenderAuth(object result)
    {
        if (result is AuthSessionResult session)
        {
            Response.Cookies.Append(Cookie, session.RefreshToken, new CookieOptions
            {
                HttpOnly = true, Secure = Request.IsHttps || !env.IsDevelopment(), SameSite = SameSiteMode.Lax,
                Path = "/api/v1/auth/token", MaxAge = TimeSpan.FromSeconds(session.Seconds)
            });
            if (session.NoStore) Response.Headers.CacheControl = "no-store";
            return session.Body;
        }
        if (result is AuthError error)
            return error.IncludeErrors
                ? StatusCode(error.Status, new { code = "UNAUTHORIZED", message = error.Message, errors = (object?)null, traceId = HttpContext.TraceIdentifier })
                : StatusCode(error.Status, new { code = "SERVICE_UNAVAILABLE", message = error.Message, traceId = HttpContext.TraceIdentifier });
        return result;
    }
}
