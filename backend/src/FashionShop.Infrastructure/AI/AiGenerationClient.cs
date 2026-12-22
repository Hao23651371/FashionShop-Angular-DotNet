using FashionShop.Application;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Text;

namespace FashionShop.Infrastructure;

public sealed class AiGenerationClient(IHttpClientFactory clients, IConfiguration Config, ILogger<AiGenerationClient> log) : IChatAdvice, IReportAdvice // Lớp này dùng để gọi các dịch vụ AI bên ngoài, không lưu trữ trạng thái hội thoại. Các lớp khác sẽ quản lý trạng thái hội thoại.
{
    HttpClient Client() => clients.CreateClient();
    string Ollama => Config["Ollama:Url"]?.TrimEnd('/') ?? "http://localhost:11434"; // địa chỉ mặc định của Ollama nếu không có trong cấu hình

    public async Task<string?> Gemini(string prompt, bool chat, CancellationToken token) // Gọi dịch vụ Gemini của Google để tạo ra câu trả lời. Nếu chat=true thì dùng khóa riêng của chatbot, không dùng để gửi báo cáo doanh thu.
    {
        // Khóa riêng của chatbot không được dùng để gửi báo cáo doanh thu.
        var key = Config["Gemini:Key"] ?? (chat ? Config["Chatbot:GeminiKey"] : null);
        if (string.IsNullOrWhiteSpace(key))
            return null;
        using var client = Client();
        client.Timeout = TimeSpan.FromSeconds(chat ? 9 : 25);
        client.DefaultRequestHeaders.Add("x-goog-api-key", key);
        var model = Config["Gemini:Model"] ?? (chat ? Config["Chatbot:GeminiModel"] : null) ?? "gemini-2.5-flash";
        using var response = await client.PostAsJsonAsync("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", new { contents = new[] { new { parts = new[] { new { text = prompt } } } } }, token);
        response.EnsureSuccessStatusCode();
        var data = await response.Content.ReadFromJsonAsync<JsonElement>();
        if (!data.TryGetProperty("candidates", out var candidates) || candidates.GetArrayLength() == 0)
            return null;
        return candidates[0].GetProperty("content").GetProperty("parts")[0].GetProperty("text").GetString();
    }

    public async Task<(string? Text, string? Provider)> Advise(string prompt, CancellationToken token) // Gọi dịch vụ AI bên ngoài để tạo ra câu trả lời, trả về cả tên nhà cung cấp để lưu vào trạng thái hội thoại.
    {
        var answer = new StringBuilder();
        string? source = null;
        await StreamAdvice(prompt, (chunk, provider) =>
        {
            answer.Append(chunk);
            source = provider;
            return Task.CompletedTask;
        }, token);
        return (source == null ? null : answer.ToString().Trim(), source);
    }

    public async Task<bool> StreamAdvice(string prompt, Func<string, string, Task> emit, CancellationToken token)
    {
        var preferOllama = string.Equals(Config["Chatbot:Provider"], "ollama", StringComparison.OrdinalIgnoreCase);
        var providers = preferOllama ? new[] { "Ollama" } : Config.GetValue("Chatbot:FallbackToOllama", true)
            ? new[] { "Gemini", "Ollama" } : new[] { "Gemini" };
        foreach (var provider in providers)
        {
            var sent = false;
            // Giữ đệm theo câu để không đưa link/giá do AI bịa vào giao diện.
            var buffer = new StringBuilder();
            async Task Send(string text)
            {
                if (string.IsNullOrWhiteSpace(text) || Regex.IsMatch(text, @"https?:|www\.|/shop/|₫|\d+\s*(đồng|k\b|vnd|đ\b)|\bID\s*:", RegexOptions.IgnoreCase)) return;
                await emit(text, provider);
                sent = true;
            }
            try
            {
                using var timeout = CancellationTokenSource.CreateLinkedTokenSource(token);
                timeout.CancelAfter(TimeSpan.FromSeconds(provider == "Gemini" ? 25 : 40));
                using var client = Client();
                using var request = CreateStreamRequest(provider, prompt);
                if (request == null) continue;
                using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, timeout.Token);
                response.EnsureSuccessStatusCode();
                using var stream = await response.Content.ReadAsStreamAsync(timeout.Token);
                using var reader = new StreamReader(stream);
                while (await reader.ReadLineAsync(timeout.Token) is string line)
                {
                    if (string.IsNullOrWhiteSpace(line)) continue;
                    if (provider == "Gemini")
                    {
                        if (!line.StartsWith("data:", StringComparison.Ordinal)) continue;
                        line = line[5..].TrimStart();
                        if (line == "[DONE]") break;
                    }
                    using var doc = JsonDocument.Parse(line);
                    var root = doc.RootElement;
                    if (root.TryGetProperty("error", out _)) throw new InvalidOperationException("AI provider returned an error");
                    if (provider == "Gemini")
                    {
                        if (root.TryGetProperty("candidates", out var candidates) && candidates.GetArrayLength() > 0 &&
                            candidates[0].TryGetProperty("content", out var content) && content.TryGetProperty("parts", out var parts))
                            foreach (var part in parts.EnumerateArray())
                            {
                                if (part.TryGetProperty("thought", out var thought) && thought.ValueKind == JsonValueKind.True) continue;
                                if (part.TryGetProperty("text", out var text)) buffer.Append(text.GetString());
                            }
                    }
                    else if (root.TryGetProperty("response", out var answer)) buffer.Append(answer.GetString());

                    // Chuyển các câu đã hoàn thành ngay khi nhận, không chờ toàn bộ phản hồi.
                    while (true)
                    {
                        var current = buffer.ToString();
                        var boundary = Regex.Match(current, @"[!?](?=\s|$)|\.(?=\s)|\n");
                        if (!boundary.Success) break;
                        var end = boundary.Index + boundary.Length;
                        while (end < current.Length && char.IsWhiteSpace(current[end])) end++;
                        await Send(current[..end]);
                        buffer.Remove(0, end);
                    }
                    if (buffer.Length > 8192) throw new InvalidOperationException("AI response too long");
                    if (provider == "Ollama" && root.TryGetProperty("done", out var done) && done.ValueKind == JsonValueKind.True) break;
                }
                await Send(buffer.ToString());
                if (sent) return true;
            }
            catch (Exception ex) when (!token.IsCancellationRequested && ex is HttpRequestException or IOException or JsonException or OperationCanceledException or InvalidOperationException)
            {
                log.LogWarning("{Provider} streaming unavailable: {Reason}", provider, ex.GetType().Name);
                // Sau khi đã trả chữ, không đổi provider giữa chừng. Backend vẫn bổ sung dữ liệu thật.
                if (sent) return true;
            }
        }
        token.ThrowIfCancellationRequested();
        return false;
    }

    HttpRequestMessage? CreateStreamRequest(string provider, string prompt)
    {
        if (provider == "Gemini")
        {
            var key = Config["Gemini:Key"] ?? Config["Chatbot:GeminiKey"];
            if (string.IsNullOrWhiteSpace(key)) return null;
            var model = Config["Gemini:Model"] ?? Config["Chatbot:GeminiModel"] ?? "gemini-2.5-flash";
            var request = new HttpRequestMessage(HttpMethod.Post,
                "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":streamGenerateContent?alt=sse");
            request.Headers.Add("x-goog-api-key", key);
            request.Content = JsonContent.Create(new
            {
                contents = new[] { new { parts = new[] { new { text = prompt } } } }
            });
            return request;
        }
        if (Config["Ollama:ChatModel"] is not { Length: > 0 } chatModel) return null;
        return new HttpRequestMessage(HttpMethod.Post, Ollama + "/api/generate")
        {
            Content = JsonContent.Create(new
            {
                model = chatModel, prompt, stream = true,
                options = new { temperature = 0.2, num_predict = 320, num_ctx = 4096 }
            })
        };
    }
}
