using FashionShop.Application;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using System.Net;
using System.Net.Http.Json;
using System.Net.Mail;
using System.Text;

namespace FashionShop.Infrastructure;

public sealed class OtpDeliveryService(IConfiguration config, IHttpClientFactory clients, ILogger<OtpDeliveryService> logger) : IOtpDelivery // gửi mã xác thực tài khoản hoặc đặt lại mật khẩu qua email
{
    public async Task<bool> Send(string email, string code, string? name, bool reset = false) // reset = true: gửi mã đặt lại mật khẩu, reset = false: gửi mã xác thực tài khoản
    {
        var recipientName = string.IsNullOrWhiteSpace(name) ? "Quý khách" : name.Trim();
        var subject = reset ? "Đặt lại mật khẩu Fashion Shop" : "Xác thực tài khoản Fashion Shop";
        var htmlContent = OtpEmail.Render(reset, recipientName, code);
        // Không gửi mã xác thực vào luồng đơn hàng (có nhánh Google Sheets).
        if (config["N8n:OtpWebhook"] is { Length: > 0 } url)
        {
            using var client = clients.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(8);
            try
            {
                if (config["N8n:WebhookKey"] is { Length: > 0 } key)
                    client.DefaultRequestHeaders.Add("X-Api-Key", key);
                using var result = await client.PostAsJsonAsync(url, new
                {
                    eventType = reset ? "RESET_PASSWORD_OTP" : "REGISTER_OTP",
                    toEmail = email, subject, htmlContent
                });
                if (result.IsSuccessStatusCode)
                    return true;
                logger.LogWarning("n8n OTP returned HTTP {Status}", (int)result.StatusCode);
            }
            catch (Exception e) when (e is HttpRequestException or TaskCanceledException)
            {
                logger.LogWarning("n8n OTP unavailable ({Type})", e.GetType().Name);
            }
        }

        var smtp = config.GetSection("Smtp");
        if (string.IsNullOrWhiteSpace(smtp["Host"]) || string.IsNullOrWhiteSpace(smtp["From"]))
        {
            logger.LogWarning("OTP delivery unavailable. Check N8n:OtpWebhook or SMTP configuration.");
            return false;
        }
        try
        {
            using var mailer = new SmtpClient(smtp["Host"], smtp.GetValue("Port", 587))
            {
                EnableSsl = true,
                Credentials = new NetworkCredential(smtp["User"], smtp["Password"])
            };
            using var message = new MailMessage(smtp["From"]!, email, subject, htmlContent)
            {
                IsBodyHtml = true, BodyEncoding = Encoding.UTF8, SubjectEncoding = Encoding.UTF8
            };
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(8));
            await mailer.SendMailAsync(message, timeout.Token);
            return true;
        }
        catch (Exception e) when (e is SmtpException or OperationCanceledException or FormatException)
        {
            logger.LogWarning("OTP SMTP failed ({Type})", e.GetType().Name);
            return false;
        }
    }

}
