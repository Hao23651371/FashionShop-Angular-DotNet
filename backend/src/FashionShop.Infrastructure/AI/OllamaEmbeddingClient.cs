using FashionShop.Application;
using Microsoft.Extensions.Configuration;
using System.Net.Http.Json;
using System.Text.Json;

namespace FashionShop.Infrastructure;

public sealed class OllamaEmbeddingClient(IHttpClientFactory clients, IConfiguration config)
{
    public async Task<string> Embed(string input, CancellationToken token) // Gọi dịch vụ Ollama để tạo embedding vector cho chuỗi input, trả về chuỗi JSON của mảng float[1024]
    {
        using var client = clients.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(60);
        using var response = await client.PostAsJsonAsync((config["Ollama:Url"]?.TrimEnd('/') ?? "http://localhost:11434") + "/api/embed", new { model = "bge-m3", input }, token);
        response.EnsureSuccessStatusCode();
        var data = await response.Content.ReadFromJsonAsync<JsonElement>(token);
        var vector = data.GetProperty("embeddings")[0].Deserialize<float[]>();
        if (vector?.Length != 1024) throw new Fault(503, "Sai kích thước vector");
        return JsonSerializer.Serialize(vector);
    }


}
