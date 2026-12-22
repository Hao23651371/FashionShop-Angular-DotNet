using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using System.Net.Http.Json;

namespace FashionShop.Infrastructure;

// Làm nóng model như bản Java, chạy nền và không cản API khởi động nếu Ollama tắt.
public sealed class ChatbotWarmupWorker(OllamaEmbeddingClient embedding, IHttpClientFactory clients,
    IConfiguration config, ILogger<ChatbotWarmupWorker> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken) // là async để không block thread pool, nhưng không cần await vì không quan tâm kết quả
    {
        if (!config.GetValue("Chatbot:Warmup", true)) return;
        try { await embedding.Embed("áo", stoppingToken); }
        catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
        { log.LogInformation("Embedding warm-up skipped: {Reason}", ex.GetType().Name); }
        if (stoppingToken.IsCancellationRequested || config["Ollama:ChatModel"] is not { Length: > 0 } model)
            return;
        if (!string.Equals(config["Chatbot:Provider"], "ollama", StringComparison.OrdinalIgnoreCase) &&
            !config.GetValue("Chatbot:FallbackToOllama", true)) return;
        try
        {
            using var client = clients.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(40);
            var url = (config["Ollama:Url"]?.TrimEnd('/') ?? "http://localhost:11434") + "/api/generate";
            using var response = await client.PostAsJsonAsync(url, new { model, prompt = "", stream = false, keep_alive = "5m" }, stoppingToken);
            response.EnsureSuccessStatusCode();
        }
        catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
        { log.LogInformation("Ollama chat warm-up skipped: {Reason}", ex.GetType().Name); }
    }
}
