import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import {
  Component,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { CheckoutService, WalletPaymentSessionResponse } from './checkout.service';

const WALLETS = ['ZaloPay', 'MoMo', 'ShopeePay'] as const;

@Component({
  selector: 'app-payment-gateway',
  standalone: true,
  imports: [DecimalPipe, RouterLink],
  templateUrl: './payment-gateway.component.html',
  styleUrl: './payment-gateway.component.css',
})
export class PaymentGatewayComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly checkoutService = inject(CheckoutService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(ConfirmDialogService);

  private readonly platformId = inject(PLATFORM_ID);

  readonly wallets = WALLETS;
  readonly wallet = signal<(typeof WALLETS)[number]>('ZaloPay');

  readonly loading = signal(true);
  readonly processing = signal(false);
  readonly session = signal<WalletPaymentSessionResponse | null>(null);
  readonly remainingSeconds = signal(0);

  private readonly destroyRef = inject(DestroyRef);
  private confirming = false;
  private deadline = 0;

  // Decorative pattern seeded by the order code, as in the Java sandbox.
  readonly qrPath = computed(() => {
    let hash = 2166136261;
    for (const ch of this.session()?.orderCode ?? '')
      hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
    let path = '';
    for (let y = 0; y < 25; y++)
      for (let x = 0; x < 25; x++) {
        if ((y < 8 && (x < 8 || x > 16)) || (x < 8 && y > 16)) continue;
        hash ^= hash << 13;
        hash ^= hash >>> 17;
        hash ^= hash << 5;
        if ((hash >>> 0) / 4294967296 > 0.52) path += 'M' + x + ' ' + y + 'h1v1h-1z';
      }
    return path;
  });

  private orderId = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    this.orderId = Number(this.route.snapshot.paramMap.get('id'));
    if (!this.orderId) {
      void this.router.navigate(['/orders']);
      return;
    }

    this.loadSession();
  }
  private loadSession() {
    this.processing.set(true);
    this.checkoutService
      .getWalletSession(this.orderId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.session.set(res);
          this.remainingSeconds.set(Math.max(0, res.remainingSeconds));
          this.loading.set(false);
          if (res.remainingSeconds <= 0) {
            void this.router.navigate(['/orders', this.orderId]);
          } else if (isPlatformBrowser(this.platformId)) {
            this.processing.set(false);
            this.deadline = Date.now() + res.remainingSeconds * 1000;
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
    if (this.processing()) return;
    this.stopTimer();
    this.processing.set(true);
    this.checkoutService.confirmWalletSuccess(this.orderId).subscribe({
      next: () => {
        this.toast.success('Thanh toán ví điện tử thành công! Đơn hàng đã được xác nhận.');
        void this.router.navigate(['/orders', this.orderId]);
      },
      error: () => {
        this.loadSession();
        this.toast.error('Không thể xác nhận thanh toán.');
      },
    });
  }

  async confirmFail() {
    if (this.processing() || this.confirming) return;
    this.confirming = true;
    const ok = await this.dialog.confirm({
      title: 'Giả lập thanh toán thất bại?',
      message: 'Đơn hàng sẽ bị hủy và hoàn lại tồn kho (cùng lượt dùng mã giảm giá nếu có).',
      confirmText: 'Xác nhận thất bại',
      cancelText: 'Quay lại',
      variant: 'danger',
    });
    this.confirming = false;
    if (!ok || this.processing() || this.destroyRef.destroyed) return;

    this.stopTimer();
    this.processing.set(true);
    this.checkoutService.confirmWalletFail(this.orderId).subscribe({
      next: () => {
        this.toast.warning('Thanh toán thất bại. Đơn hàng đã được hủy và hoàn kho.');
        void this.router.navigate(['/orders', this.orderId]);
      },
      error: () => {
        this.toast.error('Không thể xác nhận hủy đơn.');
        this.loadSession();
      },
    });
  }

  formatSeconds(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  }

  private startCountdown(): void {
    this.stopTimer();
    this.timer = setInterval(() => {
      const next = Math.ceil((this.deadline - Date.now()) / 1000);
      this.remainingSeconds.set(Math.max(0, next));
      if (next <= 0) {
        this.stopTimer();
        if (this.confirming) this.dialog.close(false);
        this.loadSession();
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
    if (this.confirming) this.dialog.close(false);
    this.stopTimer();
  }
}
