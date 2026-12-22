using FashionShop.Application;
using Microsoft.Extensions.Configuration;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace FashionShop.Infrastructure;

public sealed class CloudinaryImageStore(IConfiguration config, IHttpClientFactory clients) : IImageStore //à class dùng để tải hình ảnh lên Cloudinary và lấy đường dẫn URL của ảnh
{
    public async Task<string?> Upload(Stream image) // Upload hình ảnh lên Cloudinary và trả về đường dẫn URL của ảnh
    {
        var cfg = config.GetSection("Cloudinary");
        if (!(cfg["Secret"] != null && cfg["Key"] != null && cfg["Cloud"] != null)) throw new Fault(503, "Thiếu cấu hình Cloudinary");
        var timestamp = DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString();
        var signature = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes("timestamp=" + timestamp + cfg["Secret"])));
        using var form = new MultipartFormDataContent();
        form.Add(new StringContent(timestamp), "timestamp");
        form.Add(new StringContent(signature), "signature");
        form.Add(new StringContent(cfg["Key"]!), "api_key");
        form.Add(new StreamContent(image), "file", "image");
        using var client = clients.CreateClient();
        using var response = await client.PostAsync("https://api.cloudinary.com/v1_1/" + cfg["Cloud"] + "/image/upload", form);
        response.EnsureSuccessStatusCode();
        var data = await response.Content.ReadFromJsonAsync<JsonElement>();
        return data.GetProperty("secure_url").GetString();
    }
}
