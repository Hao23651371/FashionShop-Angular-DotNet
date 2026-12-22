using FashionShop.Domain;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace FashionShop.Application;

public sealed class AuthService(IShopRepository data, ShopActor actor, ShopSettings settings, IAccessTokenIssuer tokens, IAuthCache cache, IOtpDelivery otpDelivery, IPasswordHasher passwords) : ShopService(data, actor)
{
    bool Demo => settings.IsDevelopment && settings.DemoOtp;

    public async Task<HealthResult> Health()
    {
        using var timeout = new CancellationTokenSource(2000);
        var connected = await Data.DatabaseConnected(timeout.Token);
        return new(connected, new { status = connected ? "OK" : "DEGRADED", databaseConnected = connected, timestamp = Now.Local() });
    }

    public object Me()
    {
        if (Aid == 0)
            return new
            {
                authenticated = false,
                cartCount = 0,
                wishlistCount = 0
            };
        var a = Get(Data.Find<Account>(Aid));
        var u = Get(Data.Find<UserProfile>(Uid));
        return new
        {
            authenticated = true,
            accountId = Aid,
            profileId = Uid,
            a.Email,
            a.Role,
            u.FullName,
            cartCount = Data.VisibleCartCount(Uid),
            wishlistCount = Data.LikedCount(Uid)
        };
    }

    Account? Lookup(string credential)
    {
        var email = credential.Trim().ToLowerInvariant();
        var phone = Rules.Phone(email);
        return Data.AccountByCredential(email, phone);
    }

    static string Hash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
    object Issue(Account a, RefreshSession? previous = null)
    {
        Check(a.Status == "ACTIVE", "Tài khoản bị khóa", 403);
        var u = Get(Data.ProfileByAccount(a.Id));
        var start = Now;
        var end = previous?.ExpiresAt ?? start.AddDays(7);
        var seconds = (int)(end - start).TotalSeconds;
        if (seconds <= 0)
            return SessionUnauthorized("Hết phiên");
        var raw = Convert.ToHexString(RandomNumberGenerator.GetBytes(48));
        Data.Add(new RefreshSession { AccountId = a.Id, Hash = Hash(raw), Family = previous?.Family ?? Guid.NewGuid().ToString(), ExpiresAt = end });
        var accessToken = tokens.Issue(a, u, start);
        Data.SaveChanges();
        object body;
        if (previous != null)
            body = new
            {
                accessToken,
                tokenType = "Bearer",
                expiresInSeconds = 1800
            };
        else
            body = new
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
        return new AuthSessionResult(body, raw, seconds, true);
    }

    public record Credentials(string Credential, string Password);
    public object Login(Credentials r)
    {
        var a = Lookup(r.Credential);
        if (a == null || !passwords.Verify(r.Password, a.Password))
            throw new Fault(401, "Sai thông tin đăng nhập");
        a.LastLoginAt = Now;
        return Issue(a);
    }

    RefreshSession? Session(string? token)
    {
        if (string.IsNullOrWhiteSpace(token))
            return null;
        return Data.SessionByHash(Hash(token));
    }

    static AuthError SessionUnauthorized(string message) => new(401, message, true);

    public object Refresh(string? refreshToken)
    {
        var s = Session(refreshToken);
        if (s == null)
            return SessionUnauthorized("Thiếu phiên");
        if (s.Revoked)
        {
            Data.RevokeFamily(s.Family);
            return SessionUnauthorized("Phiên đã bị thu hồi");
        }

        s.Revoked = true;
        try
        {
            return Issue(Get(Data.Find<Account>(s.AccountId)), s);
        }
        catch (Exception ex) when (Data.IsConcurrencyConflict(ex))
        {
            return SessionUnauthorized("Phiên đã sử dụng");
        }
    }

    public object Logout(string? refreshToken)
    {
        var s = Session(refreshToken);
        if (s != null)
            Data.RevokeFamily(s.Family);
        return new AuthSessionResult(Done(), "", 0, false);
    }

    public record Registration(string FullName, string Email, string PhoneNumber, string Password, string ConfirmPassword, bool TermsAccepted);
    public record Verification(string Email, string Otp);
    public record EmailInput(string Email);
    public record Recovery(string Credential);
    public record ResetInput(string Email, string Otp, string NewPassword, string ConfirmPassword);
    record Pending(string Name, string Phone, string Password, string Code, DateTime End, long? ExistingId);
    static string Code() => RandomNumberGenerator.GetInt32(100000, 1000000).ToString();
    static AuthError DeliveryUnavailable() => new(503, "Chưa gửi được mã xác thực. Vui lòng thử lại sau.", false);

    Task<bool> Send(string email, string code, string? name, bool reset = false) =>
        Demo ? Task.FromResult(true) : otpDelivery.Send(email, code, name, reset);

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
        var pending = new Pending(r.FullName.Trim(), phone, passwords.HashPassword(r.Password), Code(), Now.AddMinutes(5), existing?.Id);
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

    public object Verify(Verification r)
    {
        var email = r.Email.Trim().ToLowerInvariant();
        var p = FindPending(email);
        Check((Demo && r.Otp == "111111") || (p.End > Now && p.Code == r.Otp), "OTP không hợp lệ");
        using var tx = Data.BeginTransaction();
        // Verification of an existing registration must never replace its password or profile.
        if (p.ExistingId is long existingId)
        {
            var updated = Data.VerifyExistingAccount(existingId, email);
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
        Data.Add(a);
        Data.SaveChanges();
        Data.Add(new UserProfile { AccountId = a.Id, FullName = p.Name, PhoneNumber = p.Phone });
        Data.SaveChanges();
        tx.Commit();
        cache.Remove("register:" + email);
        return Done("Đăng ký thành công");
    }

    public async Task<object> Recover(Recovery r)
    {
        var a = Get(Lookup(r.Credential));
        a.VerificationCode = Code();
        a.VerificationExpiry = Now.AddMinutes(5);
        var name = await Data.ProfileName(a.Id);
        if (!await Send(a.Email, a.VerificationCode, name, reset: true)) return DeliveryUnavailable();
        Data.SaveChanges();
        return new
        {
            a.Email,
            maskedCredential = a.Email[..1] + "***" + a.Email[a.Email.IndexOf('@')..],
            message = "Vui lòng kiểm tra email để lấy mã xác thực."
        };
    }

    public Task<object> Again(EmailInput r) => Recover(new(r.Email));
    Account VerifyReset(string email, string otp)
    {
        Check(email.Contains('@'));
        var a = Get(Lookup(email));
        Check(a.VerificationCode != null && ((Demo && otp == "111111") || (a.VerificationCode == otp && a.VerificationExpiry > Now)), "OTP không hợp lệ");
        return a;
    }

    public object VerifyRecovery(Verification r)
    {
        VerifyReset(r.Email, r.Otp);
        return Done();
    }

    public object Reset(ResetInput r)
    {
        var a = VerifyReset(r.Email, r.Otp);
        Check(r.NewPassword.Length >= 8 && r.NewPassword == r.ConfirmPassword);
        a.Password = passwords.HashPassword(r.NewPassword);
        a.VerificationCode = null;
        a.VerificationExpiry = null;
        using var tx = Data.BeginTransaction();
        Data.SaveChanges();
        Data.RevokeAccountSessions(a.Id);
        tx.Commit();
        return Done();
    }
}
