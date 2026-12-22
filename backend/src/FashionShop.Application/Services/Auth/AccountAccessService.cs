namespace FashionShop.Application;

// Kiểm tra tài khoản hiện tại khi xác thực access token, không phụ thuộc HTTP.
public sealed class AccountAccessService(IShopRepository data)
{
    public async Task<bool> Valid(long accountId, string role)
    {
        var account = await data.FindAccount(accountId);
        if (account?.Status == "BANNED") throw new Fault(403, "Tài khoản bị khóa");
        return account != null && account.Role == role;
    }
}
