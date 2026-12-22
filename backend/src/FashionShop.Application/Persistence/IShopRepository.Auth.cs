using FashionShop.Domain;

namespace FashionShop.Application;

public partial interface IShopRepository
{
    Account? AccountByCredential(string email, string phone);
    UserProfile? ProfileByAccount(long accountId);
    RefreshSession? SessionByHash(string hash);
    void RevokeFamily(string family);
    int VerifyExistingAccount(long existingId, string email);
    Task<string?> ProfileName(long accountId);
    void RevokeAccountSessions(long accountId);
}
