using FashionShop.Application;
using FashionShop.Domain;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.IdentityModel.Tokens;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;

namespace FashionShop.Infrastructure;

public sealed class PasswordHasher : IPasswordHasher
{
    public string HashPassword(string password) => BCrypt.Net.BCrypt.HashPassword(password);
    public bool Verify(string password, string hash) => BCrypt.Net.BCrypt.Verify(password, hash);
}

public sealed class AccessTokenIssuer(SymmetricSecurityKey key) : IAccessTokenIssuer
{
    public string Issue(Account account, UserProfile profile, DateTime start)
    {
        var jwt = new JwtSecurityToken("FashionShop", "Angular",
            new Claim[] { new("sub", account.Id.ToString()), new("profileId", profile.Id.ToString()),
                new("email", account.Email), new("role", account.Role), new("jti", Guid.NewGuid().ToString()) },
            start, start.AddMinutes(30), new SigningCredentials(key, SecurityAlgorithms.HmacSha256)); // tạo một đối tượng JwtSecurityToken với các thông tin về người dùng và thời gian hết hạn30' , sau đó ký bằng khóa bảo mật đối xứng được cung cấp.
        return new JwtSecurityTokenHandler().WriteToken(jwt);
    }
}

public sealed class AuthCache(IMemoryCache cache) : IAuthCache //lớp này cung cấp các phương thức để lưu trữ và truy xuất dữ liệu xác thực trong bộ nhớ cache, sử dụng IMemoryCache của ASP.NET Core.
{
    public T? Get<T>(string key) where T : class => cache.Get<T>(key);
    public void Set<T>(string key, T value, TimeSpan lifetime) where T : class => cache.Set(key, value, lifetime);
    public void Remove(string key) => cache.Remove(key);
}
