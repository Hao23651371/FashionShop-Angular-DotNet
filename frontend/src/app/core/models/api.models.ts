import {
  AccountStatus,
  CategoryStatus,
  CustomerTargetType,
  DiscountType,
  Gender,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ProductStatus,
  Role,
  StockMovementType,
  VariantStatus,
} from './enums';

// ===== Common =====
export interface PagedResponse<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface ApiErrorResponse {
  code: string;
  message: string;
  errors?: Record<string, string[]>;
  traceId?: string;
}

export interface MessageResponse {
  message: string;
}

export interface ActionMessageResponse {
  success: boolean;
  message: string;
}

export interface HealthResponse {
  status: 'OK' | 'DEGRADED';
  databaseConnected: boolean;
  timestamp: string;
}

// ===== Auth (JWT Bearer in RAM + Refresh Token in HttpOnly Cookie) =====
export interface LoginRequest {
  credential: string;
  password: string;
}

export interface LoginResponse {
  tokenType: 'Bearer';
  accessToken: string;
  expiresInSeconds: number;
  accountId: number;
  profileId: number;
  email: string;
  fullName: string;
  role: Role;
  redirectPath: string;
  message: string;
}

export interface RefreshTokenResponse {
  tokenType: 'Bearer';
  accessToken: string;
  expiresInSeconds: number;
}

export interface CurrentUserResponse {
  authenticated: boolean;
  accountId?: number;
  profileId?: number;
  email?: string;
  fullName?: string;
  role?: Role;
  cartCount: number;
  wishlistCount: number;
}

export interface RegisterSendOtpRequest {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
  confirmPassword: string;
  termsAccepted: boolean;
}

export interface RegisterSendOtpResponse {
  email: string;
  message: string;
  expiresInSeconds: number;
}

export interface VerifyOtpRequest {
  email: string;
  otp: string;
}

export interface VerifyOtpResponse {
  success: boolean;
  message: string;
  expired?: boolean;
}

export interface ResendOtpRequest {
  email: string;
}

export interface ForgotPasswordSendOtpRequest {
  credential: string;
}

export interface ForgotPasswordSendOtpResponse {
  email: string;
  maskedCredential: string;
  message: string;
}

export interface ResetPasswordRequest {
  email: string;
  otp: string;
  newPassword: string;
  confirmPassword: string;
}

// ===== Storefront & Catalog =====
export interface PublicCategoryDto {
  id: number;
  name: string;
}

export interface ColorOptionDto {
  name: string;
  hex: string;
}

export interface ProductCardDto {
  id: number;
  name: string;
  categoryName: string;
  imageUrl: string | null;
  price: number;
  salePrice: number | null;
  onSale: boolean;
  discountPercent: number;
  gender: Gender;
  colors: ColorOptionDto[];
  soldOut: boolean;
}

export interface ProductVariantDto {
  id: number;
  size: string;
  color: string;
  sku: string | null;
  stockQuantity: number;
  inStock: boolean;
}

export interface ProductDetailDto {
  id: number;
  name: string;
  categoryId: number;
  categoryName: string;
  description: string | null;
  imageUrl: string | null;
  imageUrls: string[];
  price: number;
  salePrice: number | null;
  onSale: boolean;
  discountPercent: number;
  currentPrice: number;
  gender: Gender;
  genderLabel: string;
  status: ProductStatus;
  createdAt: string;
  totalStock: number;
  soldOut: boolean;
  variants: ProductVariantDto[];
  colors: ColorOptionDto[];
  sizes: string[];
}

export interface ProductDetailResponse {
  product: ProductDetailDto;
  relatedProducts: ProductCardDto[];
  isWishlisted: boolean;
}

export interface ProductSearchSuggestionDto {
  id: number;
  name: string;
  categoryName: string;
  imageUrl: string | null;
  price: number;
  salePrice: number | null;
  onSale: boolean;
}

// ===== Wishlist, Cart, Checkout & Orders =====
export interface WishlistResponse {
  items: ProductCardDto[];
  count: number;
}

export interface WishlistToggleResponse {
  liked: boolean;
  count: number;
}

export interface CartItemDto {
  cartItemId: number;
  variantId: number;
  productId: number;
  productName: string;
  imageUrl: string | null;
  size: string;
  color: string;
  sku: string | null;
  unitPrice: number;
  originalPrice: number;
  onSale: boolean;
  quantity: number;
  stockQuantity: number;
  lineSubtotal: number;
}

export interface CartResponse {
  shippingFee: number;
  items: CartItemDto[];
  cartCount: number;
  subtotal: number;
}

export interface OrderItemDto {
  id: number;
  variantId: number | null;
  productId: number | null;
  productName: string;
  imageUrl: string | null;
  size: string;
  color: string;
  unitPrice: number;
  quantity: number;
  lineSubtotal: number;
}

export interface OrderDetailResponse {
  id: number;
  orderCode: string;
  status: OrderStatus;
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  couponCode: string | null;
  cancelReason: string | null;
  createdAt: string;
  completedAt: string | null;
  cancelledAt: string | null;
  recipientName: string;
  recipientPhone: string;
  shippingAddress: string;
  note: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paidAt: string | null;
  canCancel: boolean;
  bankQrUrl: string | null;
  items: OrderItemDto[];
}

// ===== Admin Core Summaries =====
export interface AdminCategoryDto {
  id: number;
  name: string;
  status: CategoryStatus;
  productCount: number;
}

export interface AdminUserDto {
  id: number;
  email: string;
  fullName: string | null;
  phoneNumber: string | null;
  role: Role;
  status: AccountStatus;
  emailVerified: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface AdminCouponDto {
  id: number;
  code: string;
  name: string;
  description: string | null;
  discountType: DiscountType;
  discountValue: number;
  maxDiscount: number | null;
  minOrderValue: number | null;
  quantity: number;
  usedCount: number;
  perUserLimit: number;
  targetCustomerType: CustomerTargetType;
  applicableCategoryId: number | null;
  applicableCategoryName: string | null;
  startDate: string;
  endDate: string;
  status: string;
  computedStatus: 'ACTIVE' | 'PAUSED' | 'UPCOMING' | 'EXPIRED';
  totalDiscountAmount: number;
  totalRevenueGenerated: number;
}

export interface StockHistoryItemDto {
  id: number;
  receiptCode: string | null;
  type: StockMovementType;
  variantId: number;
  productName: string;
  sku: string | null;
  size: string;
  color: string;
  quantityChange: number;
  stockAfter: number;
  supplier: string | null;
  importPrice: number | null;
  reason: string | null;
  orderCode: string | null;
  performedByName: string;
  performedByEmail: string | null;
  createdAt: string;
}

export interface InventoryVariantRowDto {
  variantId: number;
  productId: number;
  productName: string;
  categoryName: string;
  imageUrl: string | null;
  sku: string | null;
  size: string;
  color: string;
  stockQuantity: number;
  stockLevel: 'OUT' | 'LOW' | 'AVAILABLE';
  status: VariantStatus;
}
