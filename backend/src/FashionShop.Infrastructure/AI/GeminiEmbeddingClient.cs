using FashionShop.Application;
using Microsoft.Extensions.Configuration;
using System.Net.Http.Json;
using System.Text.Json;

namespace FashionShop.Infrastructure;

public sealed class GeminiEmbeddingClient(IHttpClientFactory clients, IConfiguration config)
{
    public const string Model = "gemini-embedding-2";
    string? Key => config["Chatbot:GeminiKey"] ?? config["Gemini:Key"];
    public bool Enabled => !string.IsNullOrWhiteSpace(Key);

    // Gemini Embedding 2 phân biệt tài liệu và truy vấn bằng tiền tố.
    public Task<string> Query(string query, CancellationToken token) =>
        Embed("task: search result | query: " + query, token);

    public Task<string> Product(string title, string details, CancellationToken token) =>
        Embed($"title: {title} | text: {details}", token);

    async Task<string> Embed(string input, CancellationToken token)
    {
        if (!Enabled) throw new Fault(503, "Chưa cấu hình Gemini cho chatbot");
        using var client = clients.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(10);
        client.DefaultRequestHeaders.Add("x-goog-api-key", Key);
        using var response = await client.PostAsJsonAsync(
            $"https://generativelanguage.googleapis.com/v1beta/models/{Model}:embedContent",
            new { model = $"models/{Model}", content = new { parts = new[] { new { text = input } } }, outputDimensionality = 1024 }, token);
        response.EnsureSuccessStatusCode();
        var data = await response.Content.ReadFromJsonAsync<JsonElement>(token);
        var vector = data.GetProperty("embedding").GetProperty("values").Deserialize<float[]>();
        if (vector?.Length != 1024 || vector.Any(x => !float.IsFinite(x)) || !vector.Any(x => x != 0))
            throw new Fault(503, "Vector Gemini không hợp lệ");
        return JsonSerializer.Serialize(vector);
    }


}
