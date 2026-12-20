using Microsoft.Extensions.Caching.Memory;
using System.IdentityModel.Tokens.Jwt;
using System.Net.Mail;
using System.Net;
using System.Security.Claims;

public sealed class AuthController(Shop db, SymmetricSecurityKey key, IConfiguration config, IWebHostEnvironment env, IMemoryCache cache) : ShopController(db)
{
    const string Cookie = "fs_refresh_token";
    bool Demo => env.IsDevelopment() && config.GetValue<bool>("DemoOtp");

    [HttpGet("health")]
    public async Task<IActionResult> Health()
    {
        using var timeout = new CancellationTokenSource(2000);
        bool connected;
        try
        {
            await Db.Database.ExecuteSqlRawAsync("SELECT 1", timeout.Token);
            connected = true;
        }
        catch (Exception e)when (e is Npgsql.NpgsqlException or OperationCanceledException or TimeoutException)
        {
            connected = false;
        }

        return StatusCode(connected ? 200 : 503, new { status = connected ? "OK" : "DEGRADED", databaseConnected = connected, timestamp = Now.Local() });
    }

    [HttpGet("auth/me")]
    public object Me()
    {
        if (Aid == 0)
            return new
            {
                authenticated = false,
                cartCount = 0,
                wishlistCount = 0
            };
        var a = Get(Db.Accounts.Find(Aid));
        var u = Get(Db.UserProfiles.Find(Uid));
        return new
        {
            authenticated = true,
            accountId = Aid,
            profileId = Uid,
            a.Email,
            a.Role,
            u.FullName,
            cartCount = VisibleCart.Sum(x => x.Quantity),
            wishlistCount = Db.WishlistItems.Count(x => x.UserProfileId == Uid && Visible.Any(p => p.Id == x.ProductId))
        };
    }

    Account? Lookup(string credential)
    {
        var email = credential.Trim().ToLowerInvariant();
        var phone = Rules.Phone(email);
        return email.Contains('@') ? Db.Accounts.SingleOrDefault(a => a.Email == email) : Db.Accounts.SingleOrDefault(a => Db.UserProfiles.Any(u => u.AccountId == a.Id && u.PhoneNumber == phone));
    }

    static string Hash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
    void SetCookie(string token, int seconds) => Response.Cookies.Append(Cookie, token, new CookieOptions { HttpOnly = true, Secure = Request.IsHttps || !env.IsDevelopment(), SameSite = SameSiteMode.Lax, Path = "/api/v1/auth/token", MaxAge = TimeSpan.FromSeconds(seconds) });
    object Issue(Account a, RefreshSession? previous = null)
    {
        Check(a.Status == "ACTIVE", "Tài khoản bị khóa", 403);
        var u = Get(Db.UserProfiles.SingleOrDefault(x => x.AccountId == a.Id));
        var start = Now;
        var end = previous?.ExpiresAt ?? start.AddDays(7);
        var seconds = (int)(end - start).TotalSeconds;
        if (seconds <= 0)
            return SessionUnauthorized("Hết phiên");
        var raw = Convert.ToHexString(RandomNumberGenerator.GetBytes(48));
        Db.RefreshSessions.Add(new() { AccountId = a.Id, Hash = Hash(raw), Family = previous?.Family ?? Guid.NewGuid().ToString(), ExpiresAt = end });
        var jwt = new JwtSecurityToken("FashionShop", "Angular", new Claim[] { new("sub", a.Id.ToString()), new("profileId", u.Id.ToString()), new("email", a.Email), new("role", a.Role), new("jti", Guid.NewGuid().ToString()) }, start, start.AddMinutes(30), new SigningCredentials(key, SecurityAlgorithms.HmacSha256));
        var accessToken = new JwtSecurityTokenHandler().WriteToken(jwt);
        Db.SaveChanges();
        SetCookie(raw, seconds);
        Response.Headers.CacheControl = "no-store";
        if (previous != null)
            return new
            {
                accessToken,
                tokenType = "Bearer",
                expiresInSeconds = 1800
            };
        return new
        {
            accessToken,
            tokenType = "Bearer",
            expiresInSeconds = 1800,
            accountId = a.Id,
            profileId = u.Id,
            a.Email,
            u.FullName,
            a.Role,
            redirectPath = a.Role == "CUSTOMER" ? "/" : "/admin/dashboard",
            message = "Đăng nhập thành công"
        };
    }

    public record Credentials(string Credential, string Password);
    [HttpPost("auth/login")]
    public object Login(Credentials r)
    {
        var a = Lookup(r.Credential);
        if (a == null || !BCrypt.Net.BCrypt.Verify(r.Password, a.Password))
            throw new Fault(401, "Sai thông tin đăng nhập");
        a.LastLoginAt = Now;
        return Issue(a);
    }

    RefreshSession? Session()
    {
        var origin = config["FrontendOrigin"] ?? (env.IsDevelopment() ? "http://localhost:4200" : "");
        Check(origin.Length > 0 && Request.Headers.Origin.ToString() == origin && Request.Headers["Sec-Fetch-Site"] != "cross-site" && Request.Headers["X-Requested-With"] == "XMLHttpRequest", "CSRF", 403);
        var token = Request.Cookies[Cookie];
        if (string.IsNullOrWhiteSpace(token))
            return null;
        var hash = Hash(token);
        return Db.RefreshSessions.SingleOrDefault(x => x.Hash == hash);
    }

    UnauthorizedObjectResult SessionUnauthorized(string message) =>
        Unauthorized(new { code = "UNAUTHORIZED", message, errors = (object?)null, traceId = HttpContext.TraceIdentifier });

    [HttpPost("auth/token/refresh")]
    public object Refresh()
    {
        var s = Session();
        if (s == null)
            return SessionUnauthorized("Thiếu phiên");
        if (s.Revoked)
        {
            Db.RefreshSessions.Where(x => x.Family == s.Family).ExecuteUpdate(v => v.SetProperty(x => x.Revoked, true));
            return SessionUnauthorized("Phiên đã bị thu hồi");
        }

        s.Revoked = true;
        try
        {
            return Issue(Get(Db.Accounts.Find(s.AccountId)), s);
        }
        catch (DbUpdateConcurrencyException)
        {
            return SessionUnauthorized("Phiên đã sử dụng");
        }
    }

    [HttpPost("auth/token/logout")]
    public object Logout()
    {
        var s = Session();
        if (s != null)
            Db.RefreshSessions.Where(x => x.Family == s.Family).ExecuteUpdate(v => v.SetProperty(x => x.Revoked, true));
        SetCookie("", 0);
        return Done();
    }

    public record Registration(string FullName, string Email, string PhoneNumber, string Password, string ConfirmPassword, bool TermsAccepted);
    public record Verification(string Email, string Otp);
    public record EmailInput(string Email);
    public record Recovery(string Credential);
    public record ResetInput(string Email, string Otp, string NewPassword, string ConfirmPassword);
    record Pending(string Name, string Phone, string Password, string Code, DateTime End, long? ExistingId);
    static string Code() => RandomNumberGenerator.GetInt32(100000, 1000000).ToString();
    ObjectResult DeliveryUnavailable() => StatusCode(503, new
    {
        code = "SERVICE_UNAVAILABLE",
        message = "Chưa gửi được mã xác thực. Vui lòng thử lại sau.",
        traceId = HttpContext.TraceIdentifier
    });

    async Task<bool> Send(string email, string code, string? name, bool reset = false)
    {
        if (Demo)
            return true;

        var recipientName = string.IsNullOrWhiteSpace(name) ? "Quý khách" : name.Trim();
        var subject = reset ? "Đặt lại mật khẩu Fashion Shop" : "Xác thực tài khoản Fashion Shop";
        var htmlContent = OtpEmail.Render(reset, recipientName, code);
        var logger = HttpContext.RequestServices.GetRequiredService<ILogger<AuthController>>();
        // Không gửi mã xác thực vào luồng đơn hàng (có nhánh Google Sheets).
        if (config["N8n:OtpWebhook"] is { Length: > 0 } url)
        {
            using var client = HttpContext.RequestServices.GetRequiredService<IHttpClientFactory>().CreateClient();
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

    [HttpPost("auth/register/send-otp")]
    public async Task<object> Register(Registration r)
    {
        var email = r.Email.Trim().ToLowerInvariant();
        var phone = Rules.Phone(r.PhoneNumber);
        var errors = new Dictionary<string, string[]>();
        if (r.FullName.Trim().Length is < 2 or > 100 || !Regex.IsMatch(r.FullName, @"^[\p{L}\s.'-]+$"))
            errors["fullName"] = ["Họ tên không hợp lệ"];
        if (email.Length > 150 || !Regex.IsMatch(email, @"^[a-z0-9._%+-]+@gmail\.com$") || email.Contains(".."))
            errors["email"] = ["Cần địa chỉ Gmail"];
        if (!Regex.IsMatch(r.PhoneNumber, @"^(\+84|0)[35789]([\s.-]?[0-9]){8}$"))
            errors["phoneNumber"] = ["Số điện thoại không hợp lệ"];
        if (r.Password.Length is < 6 or > 50 || r.Password.Any(char.IsWhiteSpace))
            errors["password"] = ["Cần 6–50 ký tự không khoảng trắng"];
        if (r.Password != r.ConfirmPassword)
            errors["confirmPassword"] = ["Mật khẩu không khớp"];
        if (!r.TermsAccepted)
            errors["termsAccepted"] = ["Cần đồng ý điều khoản"];
        if (errors.Count > 0)
            throw new Fault(400, "Kiểm tra thông tin đăng ký", errors);
        var existing = Lookup(email);
        var owner = Lookup(phone);
        Check((existing == null || existing is { EmailVerified: false, Role: "CUSTOMER", Status: "ACTIVE" })
            && (owner == null || owner.Id == existing?.Id), "Email hoặc điện thoại đã tồn tại", 409);
        var pending = new Pending(r.FullName.Trim(), phone, BCrypt.Net.BCrypt.HashPassword(r.Password), Code(), Now.AddMinutes(5), existing?.Id);
        if (!await Send(email, pending.Code, pending.Name)) return DeliveryUnavailable();
        cache.Set("register:" + email, pending, TimeSpan.FromMinutes(Demo ? 30 : 5));
        return new
        {
            email,
            message = "Vui lòng kiểm tra email để lấy mã xác thực.",
            expiresInSeconds = 300
        };
    }

    Pending FindPending(string email) => cache.Get<Pending>("register:" + email) ?? throw new Fault(400, "Phiên đăng ký hết hạn");
    [HttpPost("auth/register/resend-otp")]
    public async Task<object> Resend(EmailInput r)
    {
        var email = r.Email.Trim().ToLowerInvariant();
        var p = FindPending(email)with
        {
            Code = Code(),
            End = Now.AddMinutes(5)
        };
        if (!await Send(email, p.Code, p.Name)) return DeliveryUnavailable();
        cache.Set("register:" + email, p, TimeSpan.FromMinutes(Demo ? 30 : 5));
        return Done("Vui lòng kiểm tra email để lấy mã mới.");
    }

    [HttpPost("auth/register/verify-otp")]
    public object Verify(Verification r)
    {
        var email = r.Email.Trim().ToLowerInvariant();
        var p = FindPending(email);
        Check((Demo && r.Otp == "111111") || (p.End > Now && p.Code == r.Otp), "OTP không hợp lệ");
        using var tx = Db.Database.BeginTransaction();
        // Verification of an existing registration must never replace its password or profile.
        if (p.ExistingId is long existingId)
        {
            var updated = Db.Accounts.Where(x => x.Id == existingId && x.Email == email &&
                !x.EmailVerified && x.Role == "CUSTOMER" && x.Status == "ACTIVE")
                .ExecuteUpdate(set => set.SetProperty(x => x.EmailVerified, true));
            Check(updated == 1, "Tài khoản đã thay đổi. Vui lòng đăng nhập.", 409);
            tx.Commit();
            cache.Remove("register:" + email);
            return Done("Đã xác thực tài khoản. Vui lòng đăng nhập bằng mật khẩu trước đó.");
        }
        var a = new Account
        {
            Email = email,
            Password = p.Password,
            Role = "CUSTOMER",
            Status = "ACTIVE",
            CreatedAt = Now,
            EmailVerified = true
        };
        Db.Add(a);
        Db.SaveChanges();
        Db.Add(new UserProfile { AccountId = a.Id, FullName = p.Name, PhoneNumber = p.Phone });
        Db.SaveChanges();
        tx.Commit();
        cache.Remove("register:" + email);
        return Done("Đăng ký thành công");
    }

    [HttpPost("auth/forgot-password/send-otp")]
    public async Task<object> Recover(Recovery r)
    {
        var a = Get(Lookup(r.Credential));
        a.VerificationCode = Code();
        a.VerificationExpiry = Now.AddMinutes(5);
        var name = await Db.UserProfiles.Where(u => u.AccountId == a.Id).Select(u => u.FullName).FirstOrDefaultAsync();
        if (!await Send(a.Email, a.VerificationCode, name, reset: true)) return DeliveryUnavailable();
        Db.SaveChanges();
        return new
        {
            a.Email,
            maskedCredential = a.Email[..1] + "***" + a.Email[a.Email.IndexOf('@')..],
            message = "Vui lòng kiểm tra email để lấy mã xác thực."
        };
    }

    [HttpPost("auth/forgot-password/resend-otp")]
    public Task<object> Again(EmailInput r) => Recover(new(r.Email));
    Account VerifyReset(string email, string otp)
    {
        Check(email.Contains('@'));
        var a = Get(Lookup(email));
        Check(a.VerificationCode != null && ((Demo && otp == "111111") || (a.VerificationCode == otp && a.VerificationExpiry > Now)), "OTP không hợp lệ");
        return a;
    }

    [HttpPost("auth/forgot-password/verify-otp")]
    public object VerifyRecovery(Verification r)
    {
        VerifyReset(r.Email, r.Otp);
        return Done();
    }

    [HttpPost("auth/forgot-password/reset")]
    public object Reset(ResetInput r)
    {
        var a = VerifyReset(r.Email, r.Otp);
        Check(r.NewPassword.Length >= 8 && r.NewPassword == r.ConfirmPassword);
        a.Password = BCrypt.Net.BCrypt.HashPassword(r.NewPassword);
        a.VerificationCode = null;
        a.VerificationExpiry = null;
        using var tx = Db.Database.BeginTransaction();
        Db.SaveChanges();
        Db.RefreshSessions.Where(s => s.AccountId == a.Id).ExecuteUpdate(v => v.SetProperty(s => s.Revoked, true));
        tx.Commit();
        return Done();
    }
}
