using FashionShop.Domain;
using System.Text.RegularExpressions;

namespace FashionShop.Application;

public sealed class ProfileService(IShopRepository data, ShopActor actor, IPasswordHasher passwords) : ShopService(data, actor)
{
    UserProfile Person => Get(Data.Find<UserProfile>(Uid));

    Account Owner => Get(Data.Find<Account>(Aid));

    public object Profile()
    {
        var u = Person;
        var addresses = Data.UserAddresses(Uid);
        return new
        {
            profileId = Uid,
            u.FullName,
            u.PhoneNumber,
            u.BirthDate,
            Owner.Email,
            lastLoginAt = Owner.LastLoginAt?.Local(),
            orderCount = Data.UserOrderCount(Uid),
            processingCount = Data.ProcessingOrderCount(Uid),
            wishlistCount = Data.UserWishlistCount(Uid),
            addresses,
            defaultAddress = addresses.FirstOrDefault()?.Address
        };
    }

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
    public object Update(ProfileInput input)
    {
        Save(input, false);
        return Profile();
    }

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
        Data.SaveChanges();
    }

    public record PasswordInput(string CurrentPassword, string NewPassword, string ConfirmPassword);
    public object Change(PasswordInput r)
    {
        Check(passwords.Verify(r.CurrentPassword, Owner.Password), "Mật khẩu cũ không đúng");
        Check(r.NewPassword.Length >= 6 && r.NewPassword != r.CurrentPassword && r.NewPassword == r.ConfirmPassword);
        Owner.Password = passwords.HashPassword(r.NewPassword);
        Data.SaveChanges();
        return Done();
    }

    public object ChangeAdmin(PasswordInput r) => Change(r with { NewPassword = r.NewPassword.Trim(), ConfirmPassword = r.ConfirmPassword.Trim() });
    public object List() => Data.UserAddresses(Uid);
    public record AddressInput(string Address, string? RecipientName, string? RecipientPhone, bool DefaultAddress = false);
    ShippingAddress Owned(long id)
    {
        var a = Get(Data.Find<ShippingAddress>(id));
        Check(a.UserProfileId == Uid, "Không có quyền", 403);
        return a;
    }

    void MakeDefault(ShippingAddress a)
    {
        foreach (var old in Data.DefaultAddresses(Uid))
            old.DefaultAddress = false;
        a.DefaultAddress = true;
    }

    public object Add(AddressInput r) => Write(new() { UserProfileId = Uid, RecipientName = Person.FullName, RecipientPhone = Person.PhoneNumber }, r);
    public object Edit(long id, AddressInput r) => Write(Owned(id), r);
    ShippingAddress Write(ShippingAddress a, AddressInput r)
    {
        Check(r.Address.Trim().Length is> 0 and <= 255);
        a.Address = r.Address.Trim();
        if (!string.IsNullOrWhiteSpace(r.RecipientName))
            a.RecipientName = r.RecipientName.Trim();
        if (!string.IsNullOrWhiteSpace(r.RecipientPhone))
            a.RecipientPhone = r.RecipientPhone.Trim();
        if (r.DefaultAddress || !Data.HasAddresses(Uid))
            MakeDefault(a);
        if (a.Id == 0)
            Data.Add(a);
        Data.SaveChanges();
        return a;
    }

    public object Default(long id)
    {
        MakeDefault(Owned(id));
        Data.SaveChanges();
        return Done();
    }

    public object Delete(long id)
    {
        var a = Owned(id);
        if (a.DefaultAddress && Data.NextAddress(Uid, id)is { } next)
            next.DefaultAddress = true;
        Data.Remove(a);
        Data.SaveChanges();
        return Done();
    }
}
