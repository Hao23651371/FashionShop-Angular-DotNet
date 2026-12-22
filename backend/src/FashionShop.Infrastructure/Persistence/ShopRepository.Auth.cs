using FashionShop.Application;
using FashionShop.Domain;
using Microsoft.EntityFrameworkCore;

namespace FashionShop.Infrastructure;

public sealed partial class ShopRepository
{
    public Account? AccountByCredential(string email, string phone) => email.Contains('@') ? Db.Accounts.SingleOrDefault(a => a.Email == email) : Db.Accounts.SingleOrDefault(a => Db.UserProfiles.Any(u => u.AccountId == a.Id && u.PhoneNumber == phone));

    public UserProfile? ProfileByAccount(long accountId) => Db.UserProfiles.SingleOrDefault(x => x.AccountId == accountId);

    public RefreshSession? SessionByHash(string hash) => Db.RefreshSessions.SingleOrDefault(x => x.Hash == hash);

    public void RevokeFamily(string family) => Db.RefreshSessions.Where(x => x.Family == family).ExecuteUpdate(v => v.SetProperty(x => x.Revoked, true));

    public int VerifyExistingAccount(long existingId, string email) => Db.Accounts.Where(x => x.Id == existingId && x.Email == email &&
                !x.EmailVerified && x.Role == "CUSTOMER" && x.Status == "ACTIVE")
                .ExecuteUpdate(set => set.SetProperty(x => x.EmailVerified, true));

    public Task<string?> ProfileName(long accountId) => Db.UserProfiles.Where(u => u.AccountId == accountId).Select(u => u.FullName).FirstOrDefaultAsync();

    public void RevokeAccountSessions(long accountId) => Db.RefreshSessions.Where(s => s.AccountId == accountId).ExecuteUpdate(v => v.SetProperty(s => s.Revoked, true));
}
