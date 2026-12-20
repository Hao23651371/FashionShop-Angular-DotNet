import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_CONFIG } from '../../core/config/api.config';
import { CartItemDto, OrderDetailResponse } from '../../core/models/api.models';
import { PaymentMethod } from '../../core/models/enums';
import { ShippingAddressDto } from '../account/account.service';

export interface BankTransferInfoDto {
  bankId: string;
  bankName: string;
  bankAccount: string;
  bankHolder: string;
  bankMemo: string;
  bankQrUrl: string;
}

export interface CheckoutCouponOptionDto {
  id: number;
  code: string;
  name: string;
  description: string | null;
  discountType: 'PERCENT' | 'FIXED_AMOUNT' | 'FREESHIP';
  discountValue: number;
  maxDiscount: number | null;
  minOrderValue: number | null;
  applicableCategoryName: string | null;
  eligible: boolean;
  ineligibleReason: string | null;
  estimatedDiscount: number;
  endDate: string;
}

export interface CheckoutPreviewResponse {
  buyNow: boolean;
  buyNowVariantId: number | null;
  buyNowQuantity: number | null;
  buyNowProductId: number | null;
  items: CartItemDto[];
  subtotal: number;
  shippingFee: number;
  grandTotal: number;
  bankInfo: BankTransferInfoDto;
  recipientName: string;
  recipientPhone: string | null;
  addresses: ShippingAddressDto[];
  availableCoupons: CheckoutCouponOptionDto[];
}

export interface CouponPreviewResponse {
  valid: boolean;
  message: string | null;
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  bankQrUrl: string;
}

export interface PlaceOrderRequest {
  expectedItems?: Pick<CartItemDto, 'variantId' | 'quantity' | 'unitPrice'>[];
  expectedTotal?: number;
  recipientName: string;
  recipientPhone: string;
  addressId?: number | null;
  newAddress?: string | null;
  saveAsDefault?: boolean;
  note?: string | null;
  paymentMethod: PaymentMethod;
  couponCode?: string | null;
  buyNowVariantId?: number | null;
  buyNowQuantity?: number | null;
}

export interface PlaceOrderResponse {
  orderId: number;
  orderCode: string;
  status: string;
  paymentMethod: PaymentMethod;
  paymentStatus: string;
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  paymentRedirectUrl: string | null;
  bankQrUrl: string | null;
}

export interface WalletPaymentSessionResponse {
  orderId: number;
  orderCode: string;
  totalAmount: number;
  remainingSeconds: number;
  expireMinutes: number;
  status: string;
  paymentStatus: string;
}

@Injectable({ providedIn: 'root' })
export class CheckoutService {
  private readonly http = inject(HttpClient);
  private readonly base = API_CONFIG.baseUrl;

  getPreview(opts: { variantId?: number | null; productId?: number | null; quantity?: number }): Observable<CheckoutPreviewResponse> {
    let params = new HttpParams();
    if (opts.variantId) params = params.set('variantId', String(opts.variantId));
    if (opts.productId) params = params.set('productId', String(opts.productId));
    if (opts.quantity) params = params.set('quantity', String(opts.quantity));
    return this.http.get<CheckoutPreviewResponse>(`${this.base}/checkout/preview`, { params });
  }

  applyCoupon(payload: {
    couponCode: string;
    buyNowVariantId?: number | null;
    buyNowQuantity?: number | null;
  }): Observable<CouponPreviewResponse> {
    return this.http.post<CouponPreviewResponse>(`${this.base}/checkout/apply-coupon`, payload);
  }

  placeOrder(payload: PlaceOrderRequest, idempotencyKey: string): Observable<PlaceOrderResponse> {
    const headers = new HttpHeaders({ 'Idempotency-Key': idempotencyKey });
    return this.http.post<PlaceOrderResponse>(`${this.base}/orders`, payload, { headers });
  }

  getWalletSession(orderId: number): Observable<WalletPaymentSessionResponse> {
    return this.http.get<WalletPaymentSessionResponse>(`${this.base}/checkout/payment/${orderId}`);
  }

  confirmWalletSuccess(orderId: number): Observable<OrderDetailResponse> {
    return this.http.post<OrderDetailResponse>(`${this.base}/checkout/payment/${orderId}/success`, {});
  }

  confirmWalletFail(orderId: number): Observable<OrderDetailResponse> {
    return this.http.post<OrderDetailResponse>(`${this.base}/checkout/payment/${orderId}/fail`, {});
  }
}
