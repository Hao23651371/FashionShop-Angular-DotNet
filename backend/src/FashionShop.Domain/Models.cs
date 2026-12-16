namespace FashionShop.Domain;
public class MonthlyTarget
{
    public int Id { get; set; }
    public decimal Amount { get; set; }
    public string? Note { get; set; }
}

public class Account
{
    public long Id { get; set; }
    public string Email { get; set; } = "";
    public string Password { get; set; } = "";
    public string Role { get; set; } = "";
    public string Status { get; set; } = "";
    public bool EmailVerified { get; set; }
    public string? VerificationCode { get; set; }
    public DateTime? VerificationExpiry { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? LastLoginAt { get; set; }
}

public class UserProfile
{
    public long Id { get; set; }
    public string FullName { get; set; } = "";
    public string? PhoneNumber { get; set; }
    public DateOnly? BirthDate { get; set; }
    public long AccountId { get; set; }
}

public class ShippingAddress
{
    public long Id { get; set; }
    public long UserProfileId { get; set; }
    public string Address { get; set; } = "";
    public bool DefaultAddress { get; set; }
    public string? RecipientName { get; set; }
    public string? RecipientPhone { get; set; }
}

public class Category
{
    public long Id { get; set; }
    public string Name { get; set; } = "";
    public string Status { get; set; } = "";
}

public class Product
{
    public long Id { get; set; }
    public long CategoryId { get; set; }
    public string Name { get; set; } = "";
    public string? Description { get; set; }
    public decimal Price { get; set; }
    public decimal? SalePrice { get; set; }
    public string Gender { get; set; } = "";
    public string Status { get; set; } = "";
    public string? ImageUrl { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class ProductImage
{
    public long Id { get; set; }
    public long ProductId { get; set; }
    public string ImageUrl { get; set; } = "";
    public bool IsThumbnail { get; set; }
    public int DisplayOrder { get; set; }
}

public class ProductVariant
{
    public long Id { get; set; }
    public long ProductId { get; set; }
    public string Size { get; set; } = "";
    public string Color { get; set; } = "";
    public string? Sku { get; set; }
    public int StockQuantity { get; set; }
    public string Status { get; set; } = "";
    public int Version { get; set; }
}

public class Coupon
{
    public long Id { get; set; }
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public string? Description { get; set; }
    public string DiscountType { get; set; } = "";
    public decimal DiscountValue { get; set; }
    public decimal? MaxDiscount { get; set; }
    public decimal? MinOrderValue { get; set; }
    public int Quantity { get; set; }
    public int UsedCount { get; set; }
    public int PerUserLimit { get; set; }
    public string TargetCustomerType { get; set; } = "";
    public long? ApplicableCategoryId { get; set; }
    public DateTime StartDate { get; set; }
    public DateTime EndDate { get; set; }
    public string Status { get; set; } = "";
}

public class Orders
{
    public string? IdempotencyKey { get; set; }
    public string? RequestHash { get; set; }
    public long Id { get; set; }
    public string OrderCode { get; set; } = "";
    public long UserProfileId { get; set; }
    public long? CouponId { get; set; }
    public string Status { get; set; } = "";
    public decimal Subtotal { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal TotalAmount { get; set; }
    public string? CancelReason { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? CompletedAt { get; set; }
    public DateTime? CancelledAt { get; set; }
    public string RecipientName { get; set; } = "";
    public string RecipientPhone { get; set; } = "";
    public string ShippingAddress { get; set; } = "";
    public decimal ShippingFee { get; set; }
    public string? Note { get; set; }
    public string PaymentMethod { get; set; } = "";
    public string PaymentStatus { get; set; } = "";
    public DateTime? PaidAt { get; set; }
}

public class OrderItem
{
    public long Id { get; set; }
    public long OrderId { get; set; }
    public long VariantId { get; set; }
    public string ProductName { get; set; } = "";
    public string Size { get; set; } = "";
    public string Color { get; set; } = "";
    public decimal UnitPrice { get; set; }
    public int Quantity { get; set; }
}

public class StockHistory
{
    public long Id { get; set; }
    public long VariantId { get; set; }
    public string Type { get; set; } = "";
    public int QuantityChange { get; set; }
    public int StockAfter { get; set; }
    public string? Supplier { get; set; }
    public decimal? ImportPrice { get; set; }
    public string? Reason { get; set; }
    public string? ReceiptCode { get; set; }
    public long? OrderId { get; set; }
    public long? PerformedById { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class CartItem
{
    public long Id { get; set; }
    public long UserProfileId { get; set; }
    public long VariantId { get; set; }
    public int Quantity { get; set; }
    public DateTime AddedAt { get; set; }
}

public class WishlistItem
{
    public long Id { get; set; }
    public long UserProfileId { get; set; }
    public long ProductId { get; set; }
    public DateTime AddedAt { get; set; }
}

public class RefreshSession
{
    public long Id { get; set; }
    public long AccountId { get; set; }
    public string Hash { get; set; } = "";
    public string Family { get; set; } = "";
    public DateTime ExpiresAt { get; set; }
    public bool Revoked { get; set; }
}
