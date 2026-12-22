using FashionShop.Application;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using System.Threading.Channels;

namespace FashionShop.Infrastructure;

// Coalesce edits by id. The worker reads committed catalog data in its own scope.
//là class chạy ngầm (Background Service) để tự động tạo và cập nhật vector embedding của sản phẩm, phục vụ chatbot tìm kiếm ngữ nghĩa.
public sealed class ProductIndexWorker(IServiceScopeFactory scopes, GeminiEmbeddingClient embedding, ILogger<ProductIndexWorker> log) : BackgroundService, IProductIndexer
{
    readonly Channel<(long Id, bool Category)> queue = Channel.CreateUnbounded<(long, bool)>( // dùng Channel để lưu trữ các thay đổi cần cập nhật, tránh mất dữ liệu khi có nhiều thay đổi cùng lúc
        new UnboundedChannelOptions { SingleReader = true });

    public void Schedule(long id, bool category = false) => queue.Writer.TryWrite((id, category));

    protected override async Task ExecuteAsync(CancellationToken token)
    {
        if (!embedding.Enabled) return;
        // Completing the channel wakes an idle reader normally during host shutdown.
        using var shutdown = token.Register(() => queue.Writer.TryComplete());
        // Bổ sung vector còn thiếu sau khi import SQL, không ghi đè chỉ mục đã có.
        try
        {
            using var scope = scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<Shop>();
            await ChatCatalog.EnsureModelColumn(db, token);
            var missing = await db.Database.SqlQuery<long>($"""
                SELECT p.id AS "Value" FROM product p JOIN category c ON c.id=p.category_id
                LEFT JOIN product_embedding e ON e.product_id=p.id
                WHERE p.status='ACTIVE' AND c.status='VISIBLE' AND e.embedding_model IS DISTINCT FROM {GeminiEmbeddingClient.Model}
                ORDER BY p.id
                """).ToListAsync(token);
            foreach (var id in missing) Schedule(id);
        }
        catch (OperationCanceledException) when (token.IsCancellationRequested) { return; }
        catch (Exception ex)
        {
            log.LogWarning("Could not load missing product vectors: {Reason}", ex.GetType().Name);
        }
        while (!token.IsCancellationRequested && await queue.Reader.WaitToReadAsync())
        {
            var changes = new HashSet<(long Id, bool Category)>();
            while (queue.Reader.TryRead(out var change)) changes.Add(change);
            foreach (var entry in changes)
            {
                if (token.IsCancellationRequested) return;
                try
                {
                    using var scope = scopes.CreateScope();
                    var db = scope.ServiceProvider.GetRequiredService<Shop>();
                    var ids = entry.Category
                        ? await db.Products.Where(p => p.CategoryId == entry.Id).Select(p => p.Id).ToListAsync(token)
                        : new List<long> { entry.Id };
                    foreach (var id in ids)
                    {
                        var item = await (from p in db.Products join c in db.Categories on p.CategoryId equals c.Id
                            where p.Id == id && p.Status == "ACTIVE" && c.Status == "VISIBLE"
                            select new { p.Name, category = c.Name, p.Gender, p.Description }).SingleOrDefaultAsync(token);
                        if (item == null)
                        {
                            await db.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM product_embedding WHERE product_id={id}", token);
                            continue;
                        }
                        var vector = await embedding.Product(item.Name, $"{item.category} {item.Gender} {item.Description}", token);
                        await ChatCatalog.Store(db, id, vector, token);
                        log.LogInformation("Indexed product {Id} with {Model}", id, GeminiEmbeddingClient.Model);
                        await Task.Delay(TimeSpan.FromSeconds(2), token);
                    }
                }
                catch (OperationCanceledException) when (token.IsCancellationRequested)
                {
                    // The host stopped during a database or embedding request.
                    return;
                }
                catch (Exception ex)
                {
                    log.LogWarning("Catalog index update failed for {Entry}: {Reason}. Retry via admin rebuild.", entry, ex.GetType().Name);
                }
            }
        }
    }
}
