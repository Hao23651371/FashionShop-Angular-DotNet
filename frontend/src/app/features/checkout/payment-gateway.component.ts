import { DecimalPipe } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ToastService } from '../../core/services/toast.service';
import { CheckoutService, WalletPaymentSessionResponse } from './checkout.service';

@Component({
  selector: 'app-payment-gateway',
  standalone: true,
  imports: [DecimalPipe, RouterLink],
  template: `
    <div class="container py-5" style="max-width: 520px">
      <div class="custom-card p-4 p-md-5 text-center">
        @if (loading()) {
          <div class="py-4 text-muted">
            <div class="spinner-border spinner-border-sm me-2"></div>Đang kết nối cổng Ví điện tử...
          </div>
        } @else if (session(); as s) {
          <span class="badge bg-primary-subtle text-primary-emphasis rounded-pill px-3 py-2 mb-3">
            Cổng thanh toán Ví điện tử (Mô phỏng)
          </span>
          <h1 class="h4 fw-bold brand-font mb-1">Đơn hàng {{ s.orderCode }}</h1>
          <div class="display-6 fw-bold text-danger my-3">{{ s.totalAmount | number: '1.0-0' }}đ</div>

          <div class="alert alert-warning py-2 small mb-4">
            Thời gian thanh toán còn lại:
            <strong class="fs-6 ms-1">{{ formatSeconds(remainingSeconds()) }}</strong>
          </div>

          <div class="d-flex flex-column gap-2">
            <button
              type="button"
              class="btn btn-success py-2 fw-semibold"
              [disabled]="processing() || remainingSeconds() <= 0"
              (click)="confirmSuccess()"
            >
              <i class="bi bi-check-circle me-2"></i>Xác nhận thanh toán thành công
            </button>
            <button
              type="button"
              class="btn btn-outline-danger py-2"
              [disabled]="processing()"
              (click)="confirmFail()"
            >
              <i class="bi bi-x-circle me-2"></i>Mô phỏng thất bại / Hủy thanh toán
            </button>
            <a [routerLink]="['/orders', s.orderId]" class="btn btn-link btn-sm text-muted text-decoration-none mt-2">
              Xem chi tiết đơn hàng
            </a>
          </div>
        }
      </div>
    </div>
  `,
})
export class PaymentGatewayComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly checkoutService = inject(CheckoutService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly processing = signal(false);
  readonly session = signal<WalletPaymentSessionResponse | null>(null);
  readonly remainingSeconds = signal(0);

  private orderId = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    this.orderId = Number(this.route.snapshot.paramMap.get('id'));
    if (!this.orderId) {
      void this.router.navigate(['/orders']);
      return;
    }

    this.checkoutService.getWalletSession(this.orderId).subscribe({
      next: (res) => {
        this.session.set(res);
        this.remainingSeconds.set(Math.max(0, res.remainingSeconds));
        this.loading.set(false);
        if (res.remainingSeconds <= 0) {
          this.confirmFail(true);
        } else {
          this.startCountdown();
        }
      },
      error: () => {
        this.toast.warning('Phiên thanh toán không hợp lệ hoặc đã hết hạn.');
        void this.router.navigate(['/orders', this.orderId]);
      },
    });
  }

  confirmSuccess(): void {
    this.stopTimer();
    this.processing.set(true);
    this.checkoutService.confirmWalletSuccess(this.orderId).subscribe({
      next: () => {
        this.toast.success('Thanh toán ví điện tử thành công! Đơn hàng đã được xác nhận.');
        void this.router.navigate(['/orders', this.orderId]);
      },
      error: () => {
        this.processing.set(false);
        this.toast.error('Không thể xác nhận thanh toán.');
      },
    });
  }

  confirmFail(expired = false): void {
    this.stopTimer();
    this.processing.set(true);
    this.checkoutService.confirmWalletFail(this.orderId).subscribe({
      next: () => {
        this.toast.warning(
          expired
            ? 'Đã quá hạn 10 phút. Đơn hàng đã tự động hủy và hoàn kho.'
            : 'Thanh toán thất bại. Đơn hàng đã được hủy và hoàn kho.',
        );
        void this.router.navigate(['/orders', this.orderId]);
      },
      error: () => {
        this.processing.set(false);
        void this.router.navigate(['/orders', this.orderId]);
      },
    });
  }

  formatSeconds(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  private startCountdown(): void {
    this.stopTimer();
    this.timer = setInterval(() => {
      const next = this.remainingSeconds() - 1;
      this.remainingSeconds.set(Math.max(0, next));
      if (next <= 0) {
        this.confirmFail(true);
      }
    }, 1000);
  }

  private stopTimer(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  ngOnDestroy(): void {
    this.stopTimer();
  }
}
