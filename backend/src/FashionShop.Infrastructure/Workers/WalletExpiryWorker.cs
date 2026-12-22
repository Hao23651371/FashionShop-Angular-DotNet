using FashionShop.Domain;
using FashionShop.Application;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace FashionShop.Infrastructure;

// Quét cả đơn quá hạn trong thời gian API ngừng chạy.
// Dịch vụ chạy ngầm kiểm tra và tự động hủy
// đơn hàng thanh toán ví điện tử quá hạn, đồng thời hoàn kho.
public sealed class WalletExpiryWorker(IServiceScopeFactory scopes, ILogger<WalletExpiryWorker> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken token) // là async để không block thread pool, nhưng không cần await vì không quan tâm kết quả
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(30));
        do
        {
            try
            {
                await ExpireBatch(token);
            }
            catch (Exception ex) when (!token.IsCancellationRequested)
            {
                log.LogWarning(ex, "Không thể quét đơn ví hết hạn");
            }
        } while (await timer.WaitForNextTickAsync(token));
    }

    private async Task ExpireBatch(CancellationToken token)
    {
        var cutoff = DateTime.UtcNow - OrderRules.WalletLifetime;
        using var scan = scopes.CreateScope();
        var ids = await scan.ServiceProvider.GetRequiredService<Shop>().Orders
            .Where(o => o.Status == "PENDING" && o.PaymentMethod == "E_WALLET" &&
                        o.PaymentStatus == "UNPAID" && o.CreatedAt <= cutoff)
            .OrderBy(o => o.CreatedAt).Select(o => o.Id).Take(100).ToListAsync(token);

        foreach (var id in ids)
        {
            token.ThrowIfCancellationRequested();
            // Mỗi đơn có một DbContext riêng. Các cột trạng thái và tồn kho
            // được EF kiểm tra đồng thời để tránh hoàn kho hai lần.
            using var scope = scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<Shop>();
            var lifecycle = scope.ServiceProvider.GetRequiredService<OrderLifecycle>();
            try
            {
                var order = await db.Orders.SingleOrDefaultAsync(o => o.Id == id, token);
                if (order is not { Status: "PENDING", PaymentMethod: "E_WALLET", PaymentStatus: "UNPAID" }
                    || order.CreatedAt > cutoff) continue;
                lifecycle.Cancel(order, "Hết hạn thanh toán ví", null);
                await db.SaveChangesAsync(token);
                await scope.ServiceProvider.GetRequiredService<IOrderNotifier>().Notify(order);
            }
            catch (DbUpdateConcurrencyException)
            {
                log.LogInformation("Đơn {Id} hoặc tồn kho vừa thay đổi, kiểm tra lại ở lần quét sau", id);
            }
            catch (Exception ex) when (!token.IsCancellationRequested)
            {
                log.LogWarning(ex, "Không thể hủy đơn ví {Id}", id);
            }
        }
    }
}
