import { DatePipe, DecimalPipe, isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, PLATFORM_ID, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ApiErrorResponse } from '../../core/models/api.models';
import { PaymentMethod } from '../../core/models/enums';
import { ToastService } from '../../core/services/toast.service';
import {
  CheckoutCouponOptionDto,
  CheckoutPreviewResponse,
  CheckoutService,
  PlaceOrderRequest,
} from './checkout.service';

const PHONE_REGEX = /^\+?[0-9]{9,14}$/;

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [FormsModule, RouterLink, DatePipe, DecimalPipe],
  templateUrl: './checkout.component.html',
  styleUrl: './checkout.component.css',
})
export class CheckoutComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly checkoutService = inject(CheckoutService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly loading = signal(true);
  readonly preview = signal<CheckoutPreviewResponse | null>(null);
  readonly selectedAddressId = signal<number | null>(null);

  recipientName = '';
  recipientPhone = '';
  newAddress = '';
  saveAsDefault = false;
  note = '';
  paymentMethod: PaymentMethod = 'COD';

  couponCode = '';
  readonly couponPickerOpen = signal(false);
  readonly appliedCouponCode = signal<string | null>(null);
  readonly couponMessage = signal<string | null>(null);
  readonly couponError = signal(false);
  readonly applyingCoupon = signal(false);

  readonly subtotal = signal(0);
  readonly discountAmount = signal(0);
  readonly shippingFee = signal(0);
  readonly totalAmount = signal(0);
  readonly bankQrUrl = signal<string | null>(null);
  readonly qrLoadError = signal(false);
  readonly stkCopied = signal(false);
  readonly placing = signal(false);

  private idempotencyKey = '';

  ngOnInit(): void {
    this.idempotencyKey =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    const q = this.route.snapshot.queryParamMap;
    const variantId = q.get('variantId') ? Number(q.get('variantId')) : null;
    const productId = q.get('productId') ? Number(q.get('productId')) : null;
    const quantity = q.get('quantity') ? Number(q.get('quantity')) : 1;

    this.checkoutService.getPreview({ variantId, productId, quantity }).subscribe({
      next: (res) => {
        this.preview.set(res);
        this.recipientName = res.recipientName || '';
        this.recipientPhone = res.recipientPhone || '';
        const def = res.addresses.find((a) => a.defaultAddress) ?? res.addresses[0] ?? null;
        if (def) this.selectSavedAddress(def.id);

        this.subtotal.set(res.subtotal);
        this.shippingFee.set(res.shippingFee);
        this.totalAmount.set(res.grandTotal);
        this.bankQrUrl.set(res.bankInfo?.bankQrUrl ?? null);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.toast.error(
          (err.error as ApiErrorResponse)?.message ||
            'Giỏ hàng trống hoặc không thể mở trang thanh toán.',
        );
        void this.router.navigate(['/cart']);
      },
    });
  }

  selectSavedAddress(id: number): void {
    this.selectedAddressId.set(id);
    const addr = this.preview()?.addresses.find((a) => a.id === id);
    if (addr) {
      if (addr.recipientName) this.recipientName = addr.recipientName;
      if (addr.recipientPhone) this.recipientPhone = addr.recipientPhone;
    }
  }

  onCodeEdit(code: string) {
    if (this.appliedCouponCode() !== code.trim().toUpperCase()) {
      this.clearCoupon();
      this.couponMessage.set(null);
    }
    this.couponCode = code;
  }
  async copyBankAccount(stk: string) {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      await navigator.clipboard.writeText(stk);
    } catch {
      this.toast.error('Không thể sao chép tự động. Vui lòng sao chép số tài khoản thủ công.');
      return;
    }

    this.stkCopied.set(true);
    this.toast.success('Đã sao chép số tài khoản.');
    setTimeout(() => this.stkCopied.set(false), 2000);
  }

  pickCoupon(c: CheckoutCouponOptionDto): void {
    if (!c.eligible) return;
    this.couponPickerOpen.set(false);
    this.applyCouponCode(c.code);
  }

  applyCouponCode(code: string): void {
    if (this.applyingCoupon() || this.placing()) return;
    this.clearCoupon();
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) return;
    this.couponCode = trimmed;
    this.applyingCoupon.set(true);
    this.couponMessage.set(null);
    this.couponError.set(false);

    const p = this.preview();
    this.checkoutService
      .applyCoupon({
        couponCode: trimmed,
        buyNowVariantId: p?.buyNow ? p.buyNowVariantId : null,
        buyNowQuantity: p?.buyNow ? p.buyNowQuantity : null,
      })
      .subscribe({
        next: (res) => {
          this.applyingCoupon.set(false);
          if (res.valid) {
            this.couponPickerOpen.set(false);
            this.appliedCouponCode.set(trimmed);
            this.subtotal.set(res.subtotal);
            this.discountAmount.set(res.discountAmount);
            this.shippingFee.set(res.shippingFee);
            this.totalAmount.set(res.totalAmount);
            this.bankQrUrl.set(res.bankQrUrl || null);
            if (res.bankQrUrl) {
              this.qrLoadError.set(false);
            }
            this.couponError.set(false);
            this.couponMessage.set(res.message || `Đã áp dụng mã ${trimmed}.`);
          } else {
            this.couponError.set(true);
            this.couponMessage.set(res.message || 'Mã giảm giá không hợp lệ.');
          }
        },
        error: (err: HttpErrorResponse) => {
          this.applyingCoupon.set(false);

          this.couponError.set(true);
          this.couponMessage.set(
            (err.error as ApiErrorResponse)?.message || 'Không thể áp dụng mã giảm giá.',
          );
        },
      });
  }

  clearCoupon(): void {
    this.couponCode = '';
    this.appliedCouponCode.set(null);
    this.couponError.set(false);
    this.couponMessage.set('Đã bỏ chọn mã giảm giá.');
    const p = this.preview();
    if (p) {
      this.subtotal.set(p.subtotal);
      this.discountAmount.set(0);
      this.shippingFee.set(p.shippingFee);
      this.totalAmount.set(p.grandTotal);
      this.bankQrUrl.set(p.bankInfo?.bankQrUrl ?? null);
      this.qrLoadError.set(false);
    }
  }

  placeOrder(): void {
    const p = this.preview();
    if (!p?.items.length || this.applyingCoupon() || this.placing()) return;

    if (!this.recipientName.trim()) {
      this.toast.warning('Vui lòng nhập tên người nhận.');
      return;
    }
    if (!PHONE_REGEX.test(this.recipientPhone.trim())) {
      this.toast.warning('Số điện thoại nhận hàng phải gồm 9–14 chữ số (có thể bắt đầu bằng +).');
      return;
    }
    if (this.selectedAddressId() === null && !this.newAddress.trim()) {
      this.toast.warning('Vui lòng chọn hoặc nhập địa chỉ giao hàng.');
      return;
    }

    const payload: PlaceOrderRequest = {
      expectedItems: p.items.map(({ variantId, quantity, unitPrice }) => ({
        variantId, quantity, unitPrice,
      })),
      expectedTotal: this.totalAmount(),
      recipientName: this.recipientName.trim(),
      recipientPhone: this.recipientPhone.trim(),
      addressId: this.selectedAddressId(),
      newAddress: this.selectedAddressId() === null ? this.newAddress.trim() : null,
      saveAsDefault: this.selectedAddressId() === null ? this.saveAsDefault : false,
      note: this.note.trim() || null,
      paymentMethod: this.paymentMethod,
      couponCode: this.appliedCouponCode(),
      buyNowVariantId: p.buyNow ? p.buyNowVariantId : null,
      buyNowQuantity: p.buyNow ? p.buyNowQuantity : null,
    };

    this.placing.set(true);
    this.checkoutService.placeOrder(payload, this.idempotencyKey).subscribe({
      next: (res) => {
        this.placing.set(false);
        if (!p.buyNow) {
          this.auth.updateCounts({ cartCount: 0 });
        }
        this.toast.success(`Đặt hàng thành công! Mã đơn: ${res.orderCode}`);
        if (res.paymentMethod === 'E_WALLET') {
          void this.router.navigate(['/checkout/payment', res.orderId]);
        } else {
          void this.router.navigate(['/orders', res.orderId]);
        }
      },
      error: (err: HttpErrorResponse) => {
        this.placing.set(false);
        this.toast.error(
          (err.error as ApiErrorResponse)?.message || 'Đặt hàng thất bại. Vui lòng thử lại.',
        );
      },
    });
  }
}
