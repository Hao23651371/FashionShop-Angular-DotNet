using Microsoft.AspNetCore.Authorization;
using static FashionShop.Application.CatalogService;

public sealed partial class CatalogController
{
    const string Staff = "ADMIN,STAFF";

    [Authorize(Roles = Staff), HttpGet("admin/categories")]
    public object AdminCategories(string? keyword, string? status) => service.AdminCategories(keyword, status);

    [Authorize(Roles = Staff), HttpPost("admin/categories")]
    public object CreateCategory(CategoryInput r) => StatusCode(201, service.CreateCategory(r));

    [Authorize(Roles = Staff), HttpPut("admin/categories/{id}")]
    public object EditCategory(long id, CategoryInput r) => service.EditCategory(id, r);

    [Authorize(Roles = Staff), HttpPatch("admin/categories/{id}/hide")]
    public object Hide(long id) => service.Hide(id);

    [Authorize(Roles = Staff), HttpPatch("admin/categories/{id}/show")]
    public object Show(long id) => service.Show(id);

    [Authorize(Roles = Staff), HttpDelete("admin/categories/{id}")]
    public object DeleteCategory(long id) => service.DeleteCategory(id);

    [Authorize(Roles = Staff), HttpGet("admin/products")]
    public object AdminProducts(string? keyword, long? categoryId, string? status, string? stock) => service.AdminProducts(keyword, categoryId, status, stock);

    [Authorize(Roles = Staff), HttpGet("admin/products/form-meta")]
    public object Meta(string mode = "create") => service.Meta(mode);

    [Authorize(Roles = Staff), HttpGet("admin/products/{id}")]
    public object EditDetail(long id) => service.EditDetail(id);

    [Authorize(Roles = Staff), HttpPost("admin/products"), Consumes("application/json")]
    public object Create(ProductInput r) => StatusCode(201, service.Create(r));

    [Authorize(Roles = Staff), HttpPut("admin/products/{id}"), Consumes("application/json")]
    public object Edit(long id, ProductInput r) => service.Edit(id, r);

    [Authorize(Roles = Staff), HttpPost("admin/products"), Consumes("multipart/form-data")]
    public async Task<object> CreateUpload([FromForm] ProductInput r, IFormFile? image) => StatusCode(201, await service.CreateUpload(r, image?.Length ?? 0, image?.ContentType, image == null ? null : image.OpenReadStream));

    [Authorize(Roles = Staff), HttpPut("admin/products/{id}"), Consumes("multipart/form-data")]
    public Task<object> EditUpload(long id, [FromForm] ProductInput r, IFormFile? image) => service.EditUpload(id, r, image?.Length ?? 0, image?.ContentType, image == null ? null : image.OpenReadStream);

    [Authorize(Roles = Staff), HttpPatch("admin/products/{id}/toggle-status")]
    public object ToggleProduct(long id) => service.ToggleProduct(id);

    [Authorize(Roles = Staff), HttpDelete("admin/products/{id}")]
    public object DeleteProduct(long id) => service.DeleteProduct(id);
}
