using Microsoft.AspNetCore.Authorization;
using static FashionShop.Application.ProfileService;

[Authorize]
public sealed class ProfileController(ProfileService service) : ShopController
{
    [HttpGet("account/profile")]
    public object Profile() => service.Profile();

    [Authorize(Roles = "ADMIN,STAFF"), HttpGet("admin/account")]
    public object Admin() => service.Admin();

    [HttpPut("account/profile")]
    public object Update(ProfileInput input) => service.Update(input);

    [Authorize(Roles = "ADMIN,STAFF"), HttpPut("admin/account/profile")]
    public object UpdateAdmin(ProfileInput input) => service.UpdateAdmin(input);

    [HttpPut("account/password")]
    public object Change(PasswordInput r) => service.Change(r);

    [Authorize(Roles = "ADMIN,STAFF"), HttpPut("admin/account/password")]
    public object ChangeAdmin(PasswordInput r) => service.ChangeAdmin(r);

    [HttpGet("account/addresses")]
    public object List() => service.List();

    [HttpPost("account/addresses")]
    public object Add(AddressInput r) => StatusCode(201, service.Add(r));

    [HttpPut("account/addresses/{id}")]
    public object Edit(long id, AddressInput r) => service.Edit(id, r);

    [HttpPatch("account/addresses/{id}/default")]
    public object Default(long id) => service.Default(id);

    [HttpDelete("account/addresses/{id}")]
    public object Delete(long id) => service.Delete(id);
}
