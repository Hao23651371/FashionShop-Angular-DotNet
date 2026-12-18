using System.Text.Json;
using System.Threading.Channels;

// Coalesce edits by id. The worker reads committed catalog data in its own scope.
public sealed class ProductIndexWorker(IServiceScopeFactory scopes, IHttpClientFactory clients,
    IConfiguration config, ILogger<ProductIndexWorker> log) : BackgroundService
{
    readonly Channel<(long Id, bool Category)> queue = Channel.CreateUnbounded<(long, bool)>(
        new UnboundedChannelOptions { SingleReader = true });

    public void Schedule(long id, bool category = false) => queue.Writer.TryWrite((id, category));

    internal static async Task<string> Embed(IHttpClientFactory factory, IConfiguration config, string input, CancellationToken token)
    {
        using var client = factory.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(60);
        using var response = await client.PostAsJsonAsync((config["Ollama:Url"]?.TrimEnd('/') ?? "http://localhost:11434") + "/api/embed", new { model = "bge-m3", input }, token);
        response.EnsureSuccessStatusCode();
        var data = await response.Content.ReadFromJsonAsync<JsonElement>(token);
        var vector = data.GetProperty("embeddings")[0].Deserialize<float[]>();
        if (vector?.Length != 1024) throw new Fault(503, "Sai kích thước vector");
        return JsonSerializer.Serialize(vector);
    }


    protected override async Task ExecuteAsync(CancellationToken token)
    {
        // Completing the channel wakes an idle reader normally during host shutdown.
        using var shutdown = token.Register(() => queue.Writer.TryComplete());
        // Bổ sung vector còn thiếu sau khi import SQL, không ghi đè chỉ mục đã có.
        try
        {
            using var scope = scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<Shop>();
            var missing = await db.Database.SqlQuery<long>($"""
                SELECT p.id AS "Value" FROM product p JOIN category c ON c.id=p.category_id
                LEFT JOIN product_embedding e ON e.product_id=p.id
                WHERE p.status='ACTIVE' AND c.status='VISIBLE' AND e.product_id IS NULL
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
                        var vector = await Embed(clients, config, $"{item.Name} {item.category} {item.Gender} {item.Description}", token);
                        await db.Database.ExecuteSqlInterpolatedAsync(
                            $"INSERT INTO product_embedding(product_id,embedding) VALUES ({id},CAST({vector} AS vector)) ON CONFLICT(product_id) DO UPDATE SET embedding=excluded.embedding", token);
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
