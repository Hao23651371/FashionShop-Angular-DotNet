using Microsoft.AspNetCore.Authorization;
using static FashionShop.Application.UsersService;

[Authorize(Roles = "ADMIN")]
public sealed class UsersController(UsersService service) : ShopController
{
    [HttpGet("admin/users")]
    public object Users(string? keyword, string? role, string? status, bool? emailVerified, string sortDir = "asc") => service.Users(keyword, role, status, emailVerified, sortDir);

    [HttpPost("admin/users")]
    public object Create(NewUser r) => StatusCode(201, service.Create(r));

    [HttpPost("admin/users/{id}/reset-password")]
    public object Reset(long id) => service.Reset(id);

    [HttpPatch("admin/users/{id}/role")]
    public object Role(long id, RoleInput r) => service.Role(id, r);

    [HttpPatch("admin/users/{id}/toggle-status")]
    public object Toggle(long id) => service.Toggle(id);

    [HttpDelete("admin/users/{id}")]
    public object Delete(long id) => service.Delete(id);
}
