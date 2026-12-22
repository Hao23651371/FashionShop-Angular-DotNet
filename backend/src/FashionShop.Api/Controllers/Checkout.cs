using Microsoft.AspNetCore.Authorization;
using static FashionShop.Application.CheckoutService;

[Authorize]
public sealed partial class CheckoutController(CheckoutService service) : ShopController
{
    [HttpGet("cart")]
    public object Cart() => service.Cart();

    [HttpPost("cart/items")]
    public object Add(AddInput r) => service.Add(r);

    [HttpPut("cart/items/{cartItemId}")]
    public object Update(long cartItemId, QuantityInput r) => service.Update(cartItemId, r);

    [HttpDelete("cart/items/{cartItemId}")]
    public object Remove(long cartItemId) => service.Remove(cartItemId);

    [HttpDelete("cart")]
    public object Clear() => service.Clear();

    [HttpGet("checkout/preview")]
    public object Preview(long? variantId, long? productId, int quantity = 1) => service.Preview(variantId, productId, quantity);

    [HttpPost("checkout/apply-coupon")]
    public object Apply(ApplyInput r) => service.Apply(r);

    [HttpPost("orders")]
    public async Task<object> Place(PlaceInput r) => StatusCode(201, await service.Place(r, Request.Headers["Idempotency-Key"].ToString()));
}
