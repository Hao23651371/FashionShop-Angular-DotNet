import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ApiErrorResponse } from '../../core/models/api.models';
import { PaymentMethod } from '../../core/models/enums';
import { ToastService } from '../../core/services/toast.service';
import {
  CheckoutPreviewResponse,
  CheckoutService,
  PlaceOrderRequest,
} from './checkout.service';

const PHONE_REGEX = /^\+?[0-9]{9,14}$/;

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [FormsModule, RouterLink, DecimalPipe],
  template: `
    <div class="container py-4 py-md-5">
      <h1 class="h3 fw-bold brand-font mb-4">Thanh toán &amp; Đặt hàng</h1>

      @if (loading()) {
        <div class="custom-card p-5 text-center text-muted">
          <div class="spinner-border spinner-border-sm me-2"></div>Đang chuẩn bị đơn hàng...
        </div>
      } @else if (preview(); as data) {
        <div class="row g-4">
          <!-- Left: Shipping, Coupon & Payment -->
          <div class="col-lg-7">
            <!-- Shipping Info -->
            <div class="custom-card p-4 mb-4">
              <h2 class="h5 fw-bold mb-3">1. Thông tin giao hàng</h2>

              <div class="row g-3 mb-3">
                <div class="col-md-6">
                  <label class="form-label small fw-semibold">Tên người nhận</label>
                  <input type="text" class="form-control" [(ngModel)]="recipientName" maxlength="100" required />
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold">Số điện thoại nhận hàng</label>
                  <input type="tel" class="form-control" [(ngModel)]="recipientPhone" placeholder="0912345678" required />
                </div>
              </div>

              @if (data.addresses.length > 0) {
                <div class="mb-3">
                  <label class="form-label small fw-semibold">Chọn địa chỉ giao hàng</label>
                  <div class="d-flex flex-column gap-2">
                    @for (addr of data.addresses; track addr.id) {
                      <label class="border rounded-3 p-3 d-flex align-items-start gap-2" style="cursor: pointer">
                        <input
                          type="radio"
                          name="addressOption"
                          class="form-check-input mt-1"
                          [checked]="selectedAddressId() === addr.id"
                          (change)="selectSavedAddress(addr.id)"
                        />
                        <div class="small">
                          <div class="fw-semibold">
                            {{ addr.recipientName }} ({{ addr.recipientPhone }})
                            @if (addr.defaultAddress) {
                              <span class="badge bg-dark ms-1">Mặc định</span>
                            }
                          </div>
                          <div class="text-muted">{{ addr.address }}</div>
                        </div>
                      </label>
                    }
                    <label class="border rounded-3 p-3 d-flex align-items-center gap-2" style="cursor: pointer">
                      <input
                        type="radio"
                        name="addressOption"
                        class="form-check-input"
                        [checked]="selectedAddressId() === null"
                        (change)="selectedAddressId.set(null)"
                      />
                      <span class="small fw-semibold">Nhập địa chỉ giao hàng mới</span>
                    </label>
                  </div>
                </div>
              }

              @if (selectedAddressId() === null) {
                <div class="mb-3">
                  <label class="form-label small fw-semibold">Địa chỉ chi tiết mới</label>
                  <textarea
                    rows="2"
                    class="form-control"
                    maxlength="255"
                    [(ngModel)]="newAddress"
                    placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành..."
                  ></textarea>
                  <div class="form-check mt-2">
                    <input id="saveDefault" type="checkbox" class="form-check-input" [(ngModel)]="saveAsDefault" />
                    <label for="saveDefault" class="form-check-label small">Lưu làm địa chỉ mặc định</label>
                  </div>
                </div>
              }

              <div>
                <label class="form-label small fw-semibold">Ghi chú cho đơn hàng (tùy chọn)</label>
                <input type="text" class="form-control" maxlength="255" [(ngModel)]="note" placeholder="Giao giờ hành chính..." />
              </div>
            </div>

            <!-- Coupon Section -->
            <div class="custom-card p-4 mb-4">
              <h2 class="h5 fw-bold mb-3">2. Mã giảm giá (Voucher)</h2>
              <div class="input-group mb-3">
                <input
                  type="text"
                  class="form-control text-uppercase"
                  [(ngModel)]="couponCode"
                  placeholder="Nhập mã giảm giá..."
                />
                <button
                  type="button"
                  class="btn btn-dark"
                  [disabled]="applyingCoupon()"
                  (click)="applyCouponCode(couponCode)"
                >
                  @if (applyingCoupon()) { Đang kiểm tra... } @else { Áp dụng }
                </button>
                @if (appliedCouponCode()) {
                  <button type="button" class="btn btn-outline-secondary" (click)="clearCoupon()">Bỏ mã</button>
                }
              </div>

              @if (couponMessage()) {
                <div class="small mb-3" [class.text-success]="discountAmount() > 0" [class.text-danger]="discountAmount() === 0">
                  {{ couponMessage() }}
                </div>
              }

              @if (data.availableCoupons.length > 0) {
                <div class="d-flex flex-column gap-2">
                  @for (c of data.availableCoupons; track c.id) {
                    <div
                      class="border rounded-3 p-2 px-3 d-flex justify-content-between align-items-center gap-2"
                      [class.opacity-50]="!c.eligible"
                      [class.border-dark]="appliedCouponCode() === c.code"
                    >
                      <div class="small">
                        <span class="badge bg-dark font-monospace me-2">{{ c.code }}</span>
                        <strong>{{ c.name }}</strong>
                        @if (c.eligible && c.estimatedDiscount > 0) {
                          <span class="text-success ms-2">(-{{ c.estimatedDiscount | number: '1.0-0' }}đ)</span>
                        }
                        @if (!c.eligible && c.ineligibleReason) {
                          <div class="text-danger" style="font-size: 0.78rem">{{ c.ineligibleReason }}</div>
                        }
                      </div>
                      <button
                        type="button"
                        class="btn btn-outline-dark btn-sm flex-shrink-0"
                        [disabled]="!c.eligible"
                        (click)="applyCouponCode(c.code)"
                      >
                        Chọn
                      </button>
                    </div>
                  }
                </div>
              }
            </div>

            <!-- Payment Method -->
            <div class="custom-card p-4">
              <h2 class="h5 fw-bold mb-3">3. Phương thức thanh toán</h2>
              <div class="d-flex flex-column gap-2">
                <label class="border rounded-3 p-3 d-flex align-items-center gap-3" style="cursor: pointer">
                  <input type="radio" name="paymentMethod" class="form-check-input" value="COD" [(ngModel)]="paymentMethod" />
                  <div>
                    <div class="fw-semibold small">Thanh toán khi nhận hàng (COD)</div>
                    <small class="text-muted">Thanh toán tiền mặt cho đơn vị vận chuyển khi nhận hàng.</small>
                  </div>
                </label>

                <label class="border rounded-3 p-3 d-flex align-items-center gap-3" style="cursor: pointer">
                  <input type="radio" name="paymentMethod" class="form-check-input" value="BANK_TRANSFER" [(ngModel)]="paymentMethod" />
                  <div>
                    <div class="fw-semibold small">Chuyển khoản ngân hàng (VietQR)</div>
                    <small class="text-muted">Quét mã VietQR tự động điền số tiền và nội dung chuyển khoản.</small>
                  </div>
                </label>

                <label class="border rounded-3 p-3 d-flex align-items-center gap-3" style="cursor: pointer">
                  <input type="radio" name="paymentMethod" class="form-check-input" value="E_WALLET" [(ngModel)]="paymentMethod" />
                  <div>
                    <div class="fw-semibold small">Ví điện tử (Cổng mô phỏng — hạn 10 phút)</div>
                    <small class="text-muted">Chuyển sang cổng thanh toán ví điện tử ngay sau khi tạo đơn.</small>
                  </div>
                </label>
              </div>

              @if (paymentMethod === 'BANK_TRANSFER' && bankQrUrl()) {
                <div class="mt-3 p-3 bg-light rounded-3 border text-center">
                  <div class="small fw-semibold mb-2">
                    {{ data.bankInfo.bankName }} • STK: <code>{{ data.bankInfo.bankAccount }}</code> ({{ data.bankInfo.bankHolder }})
                  </div>
                  <img [src]="bankQrUrl()!" alt="VietQR" class="img-fluid rounded border bg-white p-2" style="max-width: 240px" />
                </div>
              }
            </div>
          </div>

          <!-- Right: Order Summary -->
          <div class="col-lg-5">
            <div class="custom-card p-4 sticky-top" style="top: 90px">
              <div class="d-flex justify-content-between align-items-center mb-3">
                <h2 class="h5 fw-bold mb-0">Đơn hàng ({{ data.items.length }} dòng)</h2>
                @if (data.buyNow) {
                  <span class="badge bg-dark-subtle text-dark">Mua ngay</span>
                }
              </div>

              <div class="d-flex flex-column gap-3 mb-3 pb-3 border-bottom" style="max-height: 300px; overflow-y: auto">
                @for (item of data.items; track item.variantId) {
                  <div class="d-flex gap-2 align-items-center">
                    <img
                      [src]="item.imageUrl || '/images/logo.png'"
                      [alt]="item.productName"
                      class="rounded object-fit-cover bg-light"
                      style="width: 52px; height: 64px"
                    />
                    <div class="flex-grow-1 min-w-0 small">
                      <div class="fw-semibold text-truncate">{{ item.productName }}</div>
                      <div class="text-muted">{{ item.color }} / {{ item.size }} × {{ item.quantity }}</div>
                    </div>
                    <div class="small fw-semibold">{{ item.lineSubtotal | number: '1.0-0' }}đ</div>
                  </div>
                }
              </div>

              <div class="d-flex justify-content-between small mb-2">
                <span class="text-muted">Tạm tính</span>
                <span>{{ subtotal() | number: '1.0-0' }}đ</span>
              </div>
              <div class="d-flex justify-content-between small mb-2">
                <span class="text-muted">Giảm giá</span>
                <span class="text-success">-{{ discountAmount() | number: '1.0-0' }}đ</span>
              </div>
              <div class="d-flex justify-content-between small mb-3">
                <span class="text-muted">Phí vận chuyển</span>
                <span>{{ shippingFee() | number: '1.0-0' }}đ</span>
              </div>
              <hr />
              <div class="d-flex justify-content-between align-items-baseline mb-4">
                <span class="fw-bold">Tổng thanh toán</span>
                <span class="h4 fw-bold text-danger mb-0">{{ totalAmount() | number: '1.0-0' }}đ</span>
              </div>

              <button
                type="button"
                class="btn btn-dark-custom w-100 py-2"
                [disabled]="placing()"
                (click)="placeOrder()"
              >
                @if (placing()) {
                  <span class="spinner-border spinner-border-sm me-2"></span>Đang xử lý đơn hàng...
                } @else {
                  Đặt hàng ngay
                }
              </button>
              <a routerLink="/cart" class="btn btn-link w-100 btn-sm text-decoration-none text-muted mt-2">
                Quay lại giỏ hàng
              </a>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class CheckoutComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly checkoutService = inject(CheckoutService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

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
  readonly appliedCouponCode = signal<string | null>(null);
  readonly couponMessage = signal<string | null>(null);
  readonly applyingCoupon = signal(false);

  readonly subtotal = signal(0);
  readonly discountAmount = signal(0);
  readonly shippingFee = signal(30000);
  readonly totalAmount = signal(0);
  readonly bankQrUrl = signal<string | null>(null);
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
        this.selectedAddressId.set(def ? def.id : null);

        this.subtotal.set(res.subtotal);
        this.shippingFee.set(res.shippingFee);
        this.totalAmount.set(res.grandTotal);
        this.bankQrUrl.set(res.bankInfo?.bankQrUrl ?? null);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Giỏ hàng trống hoặc không thể mở trang thanh toán.');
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

  applyCouponCode(code: string): void {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) {
      this.clearCoupon();
      return;
    }
    this.couponCode = trimmed;
    this.applyingCoupon.set(true);
    this.couponMessage.set(null);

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
            this.appliedCouponCode.set(trimmed);
            this.discountAmount.set(res.discountAmount);
            this.shippingFee.set(res.shippingFee);
            this.totalAmount.set(res.totalAmount);
            this.bankQrUrl.set(res.bankQrUrl || this.bankQrUrl());
            this.couponMessage.set(res.message || `Đã áp dụng mã ${trimmed}.`);
          } else {
            this.appliedCouponCode.set(null);
            this.discountAmount.set(0);
            this.couponMessage.set(res.message || 'Mã giảm giá không hợp lệ.');
          }
        },
        error: (err: HttpErrorResponse) => {
          this.applyingCoupon.set(false);
          this.appliedCouponCode.set(null);
          this.discountAmount.set(0);
          this.couponMessage.set((err.error as ApiErrorResponse)?.message || 'Không thể áp dụng mã giảm giá.');
        },
      });
  }

  clearCoupon(): void {
    this.couponCode = '';
    this.appliedCouponCode.set(null);
    this.couponMessage.set(null);
    const p = this.preview();
    if (p) {
      this.discountAmount.set(0);
      this.shippingFee.set(p.shippingFee);
      this.totalAmount.set(p.grandTotal);
      this.bankQrUrl.set(p.bankInfo?.bankQrUrl ?? null);
    }
  }

  placeOrder(): void {
    const p = this.preview();
    if (!p) return;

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
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Đặt hàng thất bại. Vui lòng thử lại.');
      },
    });
  }
}
