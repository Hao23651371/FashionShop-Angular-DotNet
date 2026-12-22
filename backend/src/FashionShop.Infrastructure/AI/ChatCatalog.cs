using FashionShop.Application;
using FashionShop.Domain;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;

namespace FashionShop.Infrastructure;

public sealed class ChatCatalog(Shop Db, GeminiEmbeddingClient embedding) : IChatCatalog, IEmbeddingIndex // Lớp này dùng để quản lý dữ liệu hội thoại, lưu trữ trạng thái hội thoại. Các lớp khác sẽ gọi các dịch vụ AI bên ngoài để tạo ra câu trả lời.
{
    IQueryable<Product> Visible => Db.Products.Where(p => p.Status == "ACTIVE" &&
        Db.Categories.Any(c => c.Id == p.CategoryId && c.Status == "VISIBLE"));
    Dictionary<long, string>? names;
    public IReadOnlyDictionary<long, string> Names => names ??= Db.Categories.ToDictionary(c => c.Id, c => c.Name); // Lưu trữ tên danh mục để ghép vào truy vấn tìm kiếm ngữ nghĩa

    public Task<List<Product>> Products(long? productId, string gender, CancellationToken token) // Lấy danh sách sản phẩm theo điều kiện, không bao gồm các sản phẩm đã bị xóa hoặc danh mục đã bị ẩn
    {
        var query = Visible;
        if (productId is long id) query = query.Where(p => p.Id == id);
        if (gender != "") query = query.Where(p => p.Gender == gender || p.Gender == "UNISEX");
        return query.ToListAsync(token);
    }

    public Task<List<ProductVariant>> Variants(long[] ids, CancellationToken token) =>
        Db.ProductVariants.AsNoTracking().Where(v => ids.Contains(v.ProductId) && v.Status == "ACTIVE").OrderBy(v => v.Id).ToListAsync(token);

    public Task<List<Coupon>> ActiveCoupons(DateTime now, CancellationToken token) =>
        Db.Coupons.AsNoTracking().Where(c => c.Status == "ACTIVE" && c.StartDate <= now && c.EndDate >= now && c.UsedCount < c.Quantity)
            .OrderBy(c => c.EndDate).ThenBy(c => c.Id).ToListAsync(token);

    // NULL đánh dấu vector cũ. Không tìm kiếm trên vector của model khác.
    internal static Task EnsureModelColumn(Shop db, CancellationToken token) =>
        db.Database.ExecuteSqlRawAsync("ALTER TABLE product_embedding ADD COLUMN IF NOT EXISTS embedding_model text", token);

    internal static Task Store(Shop db, long id, string vector, CancellationToken token) =>
        db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO product_embedding(product_id,embedding,embedding_model)
            VALUES ({id}, CAST({vector} AS vector), {GeminiEmbeddingClient.Model})
            ON CONFLICT(product_id) DO UPDATE SET embedding=excluded.embedding, embedding_model=excluded.embedding_model
            """, token);

    public async Task<object> Rebuild(bool force, CancellationToken token)
    {
        await Db.Database.ExecuteSqlRawAsync("CREATE EXTENSION IF NOT EXISTS vector");
        await Db.Database.ExecuteSqlRawAsync("CREATE TABLE IF NOT EXISTS product_embedding(product_id bigint PRIMARY KEY REFERENCES product(id) ON DELETE CASCADE, embedding vector(1024) NOT NULL)");
        await EnsureModelColumn(Db, token);
        var indexedCount = 0;
        foreach (var p in Visible.ToList())
        {
            if (!force && Db.Database.SqlQuery<long>($"SELECT product_id AS \"Value\" FROM product_embedding WHERE product_id={p.Id} AND embedding_model={GeminiEmbeddingClient.Model}").Any())
                continue;
            var vector = await embedding.Product(p.Name, Names[p.CategoryId] + " " + p.Gender + " " + p.Description, token);
            await Store(Db, p.Id, vector, token);
            indexedCount++;
        }

        return new
        {
            indexedCount,
            message = "Đã cập nhật chỉ mục"
        };
    }

    public async Task<List<Product>> Semantic(string q, int limit, CancellationToken token, double maxDistance = 0.6)
    {
        try
        {
            if (!embedding.Enabled) return [];
            var vector = await embedding.Query(q, token);
            List<long> ids = await Db.Database.SqlQuery<long>($"""
                SELECT e.product_id AS "Value" FROM product_embedding e JOIN product p ON p.id=e.product_id JOIN category c ON c.id=p.category_id
                WHERE p.status='ACTIVE' AND c.status='VISIBLE' AND e.embedding_model={GeminiEmbeddingClient.Model} AND (embedding <=> CAST({vector} AS vector)) <= {maxDistance}
                ORDER BY embedding <=> CAST({vector} AS vector) LIMIT {limit}
                """).ToListAsync(token);
            return Visible.Where(p => ids.Contains(p.Id)).ToList().OrderBy(p => ids.IndexOf(p.Id)).ToList();
        }
        catch (Exception ex)when (!token.IsCancellationRequested && ex is HttpRequestException or TaskCanceledException or Npgsql.PostgresException or JsonException or Fault or KeyNotFoundException or InvalidOperationException)
        {
            return[];
        }
    }

}
