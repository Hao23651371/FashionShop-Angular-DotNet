namespace FashionShop.Infrastructure;

internal static class OtpEmail
{
    // Nhúng cả hai mẫu vào DLL để chạy được từ Visual Studio và bản publish.
    static readonly string Register = Load("Register");
    static readonly string Reset = Load("Reset");

    static string Load(string name)
    {
        using var stream = typeof(OtpEmail).Assembly.GetManifestResourceStream($"Emails.{name}.html")
            ?? throw new InvalidOperationException($"Missing email template: {name}");
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }

    public static string Render(bool reset, string name, string code) =>
        (reset ? Reset : Register).Replace("{{OTP_CODE}}", code)
            .Replace("{{CUSTOMER_NAME}}", System.Net.WebUtility.HtmlEncode(name));
}
