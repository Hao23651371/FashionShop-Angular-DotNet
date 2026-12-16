using Microsoft.AspNetCore.Authorization;

[Authorize]
public sealed class ProfileController(Shop db) : ShopController(db)
{
    UserProfile Person => Get(Db.UserProfiles.Find(Uid));

    Account Owner => Get(Db.Accounts.Find(Aid));

    [HttpGet("account/profile")]
    public object Profile()
    {
        var u = Person;
        var orders = Db.Orders.Where(o => o.UserProfileId == Uid);
        var addresses = Addresses.ToList();
        return new
        {
            profileId = Uid,
            u.FullName,
            u.PhoneNumber,
            u.BirthDate,
            Owner.Email,
            lastLoginAt = Owner.LastLoginAt?.Local(),
            orderCount = orders.Count(),
            processingCount = orders.Count(x => x.Status == "PENDING" || x.Status == "CONFIRMED" || x.Status == "SHIPPING" || x.Status == "PROCESSING"),
            wishlistCount = Db.WishlistItems.Count(x => x.UserProfileId == Uid),
            addresses,
            defaultAddress = addresses.FirstOrDefault()?.Address
        };
    }

    [Authorize(Roles = "ADMIN,STAFF"), HttpGet("admin/account")]
    public object Admin() => new
    {
        accountId = Aid,
        Owner.Email,
        Owner.Role,
        Owner.Status,
        Person.FullName,
        Person.PhoneNumber,
        Person.BirthDate,
        lastLoginAt = Owner.LastLoginAt?.Local()
    };
    public record ProfileInput(string FullName, string? Phone, string? PhoneNumber, DateOnly? BirthDate);
    [HttpPut("account/profile")]
    public object Update(ProfileInput input)
    {
        Save(input, false);
        return Profile();
    }

    [Authorize(Roles = "ADMIN,STAFF"), HttpPut("admin/account/profile")]
    public object UpdateAdmin(ProfileInput input)
    {
        Save(input, true);
        return Admin();
    }

    void Save(ProfileInput r, bool staff)
    {
        var phone = Rules.Phone((staff ? r.PhoneNumber : r.Phone) ?? "");
        if (!staff)
            phone = Regex.Replace(phone, @"^\+84", "0");
        var today = DateOnly.FromDateTime(Now.Local());
        Check(r.FullName.Trim().Length is >= 2 and <= 100);
        Check(staff && phone == "" || Regex.IsMatch(phone, @"^0[35789]\d{8}$"));
        Check(staff ? r.BirthDate == null || r.BirthDate <= today : r.BirthDate <= today.AddYears(-15) && r.BirthDate > today.AddYears(-121));
        Person.FullName = r.FullName.Trim();
        Person.PhoneNumber = phone == "" ? null : phone;
        Person.BirthDate = r.BirthDate;
        Db.SaveChanges();
    }

    public record PasswordInput(string CurrentPassword, string NewPassword, string ConfirmPassword);
    [HttpPut("account/password")]
    public object Change(PasswordInput r)
    {
        Check(BCrypt.Net.BCrypt.Verify(r.CurrentPassword, Owner.Password), "Mật khẩu cũ không đúng");
        Check(r.NewPassword.Length >= 6 && r.NewPassword != r.CurrentPassword && r.NewPassword == r.ConfirmPassword);
        Owner.Password = BCrypt.Net.BCrypt.HashPassword(r.NewPassword);
        Db.SaveChanges();
        return Done();
    }

    [Authorize(Roles = "ADMIN,STAFF"), HttpPut("admin/account/password")]
    public object ChangeAdmin(PasswordInput r) => Change(r with { NewPassword = r.NewPassword.Trim(), ConfirmPassword = r.ConfirmPassword.Trim() });
    [HttpGet("account/addresses")]
    public object List() => Addresses.ToList();
    public record AddressInput(string Address, string? RecipientName, string? RecipientPhone, bool DefaultAddress = false);
    ShippingAddress Owned(long id)
    {
        var a = Get(Db.Addresses.Find(id));
        Check(a.UserProfileId == Uid, "Không có quyền", 403);
        return a;
    }

    void MakeDefault(ShippingAddress a)
    {
        foreach (var old in Addresses.Where(x => x.DefaultAddress))
            old.DefaultAddress = false;
        a.DefaultAddress = true;
    }

    [HttpPost("account/addresses")]
    public object Add(AddressInput r) => StatusCode(201, Write(new() { UserProfileId = Uid, RecipientName = Person.FullName, RecipientPhone = Person.PhoneNumber }, r));
    [HttpPut("account/addresses/{id}")]
    public object Edit(long id, AddressInput r) => Write(Owned(id), r);
    ShippingAddress Write(ShippingAddress a, AddressInput r)
    {
        Check(r.Address.Trim().Length is> 0 and <= 255);
        a.Address = r.Address.Trim();
        if (!string.IsNullOrWhiteSpace(r.RecipientName))
            a.RecipientName = r.RecipientName.Trim();
        if (!string.IsNullOrWhiteSpace(r.RecipientPhone))
            a.RecipientPhone = r.RecipientPhone.Trim();
        if (r.DefaultAddress || !Addresses.Any())
            MakeDefault(a);
        if (a.Id == 0)
            Db.Add(a);
        Db.SaveChanges();
        return a;
    }

    [HttpPatch("account/addresses/{id}/default")]
    public object Default(long id)
    {
        MakeDefault(Owned(id));
        Db.SaveChanges();
        return Done();
    }

    [HttpDelete("account/addresses/{id}")]
    public object Delete(long id)
    {
        var a = Owned(id);
        if (a.DefaultAddress && Addresses.FirstOrDefault(x => x.Id != id)is { } next)
            next.DefaultAddress = true;
        Db.Remove(a);
        Db.SaveChanges();
        return Done();
    }
}
