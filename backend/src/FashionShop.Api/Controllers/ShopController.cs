[ApiController, Route("api/v1")]
public abstract class ShopController : ControllerBase
{
    protected IActionResult FileResult(ShopFile file) => file.Name == null
        ? File(file.Bytes, file.ContentType)
        : File(file.Bytes, file.ContentType, file.Name);

    protected void ServiceKey(string key)
    {
        var config = HttpContext.RequestServices.GetRequiredService<IConfiguration>();
        var expected = config["API_KEYS:" + key];
        if (key == "N8N_REPORTS" && (User.IsInRole("ADMIN") || User.IsInRole("STAFF") ||
            (string.IsNullOrEmpty(expected) && HttpContext.RequestServices.GetRequiredService<IWebHostEnvironment>().IsDevelopment())))
            return;
        if (string.IsNullOrWhiteSpace(expected) ||
            !CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(expected), Encoding.UTF8.GetBytes(Request.Headers["X-Api-Key"].ToString())))
            throw new Fault(401, "API key không hợp lệ");
    }
}
