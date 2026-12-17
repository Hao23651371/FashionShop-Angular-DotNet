import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ApiErrorResponse, OrderDetailResponse } from '../../core/models/api.models';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { OrderService } from './order.service';

@Component({
  selector: 'app-order-detail',
  standalone: true,
  imports: [RouterLink, DecimalPipe, DatePipe],
  template: `
    <div class="container py-4 py-md-5 orders-page">
      <!-- Breadcrumb -->
      <nav aria-label="breadcrumb" class="mb-3">
        <ol class="breadcrumb fs-7 mb-0">
          <li class="breadcrumb-item"><a routerLink="/" class="text-decoration-none text-muted">Trang chủ</a></li>
          <li class="breadcrumb-item"><a routerLink="/orders" class="text-decoration-none text-muted">Đơn hàng của tôi</a></li>
          <li class="breadcrumb-item active text-dark" aria-current="page">{{ order()?.orderCode || '...' }}</li>
        </ol>
      </nav>

      <div class="row g-4">
        <!-- LEFT ACCOUNT SIDEBAR (1:1 legacy order-detail.html) -->
        <aside class="col-lg-3">
          <div class="acc-card acc-menu">
            <div class="acc-label mb-2 pb-2 border-bottom">Danh mục tài khoản</div>
            <a routerLink="/account"><i class="bi bi-person"></i> Thông tin cá nhân</a>
            <a routerLink="/orders" class="active"><i class="bi bi-bag-check"></i> Đơn hàng của tôi</a>
            <a routerLink="/account" [queryParams]="{ tab: 'address' }">
              <i class="bi bi-geo-alt"></i> Sổ địa chỉ
            </a>
            <a routerLink="/wishlist">
              <i class="bi bi-heart"></i> Sản phẩm yêu thích
              @if ((auth.currentUser()?.wishlistCount ?? 0) > 0) {
                <span class="count">{{ auth.currentUser()?.wishlistCount }}</span>
              }
            </a>
            <a routerLink="/account/security"><i class="bi bi-lock"></i> Cài đặt bảo mật</a>
            <hr class="my-2" />
            <button type="button" class="acc-menu-btn text-danger" (click)="logout()">
              <i class="bi bi-box-arrow-right"></i> Đăng xuất
            </button>
          </div>
        </aside>

        <!-- RIGHT CONTENT -->
        <section class="col-lg-9">
          @if (loading()) {
            <div class="od-empty">
              <div class="spinner-border spinner-border-sm me-2"></div>Đang tải chi tiết đơn hàng...
            </div>
          } @else if (order(); as o) {
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3 pb-2 border-bottom">
              <div>
                <h1 class="acc-title mb-1">Đơn {{ o.orderCode }}</h1>
                <p class="acc-subtitle">
                  Đặt lúc {{ o.createdAt | date: 'dd/MM/yyyy HH:mm' }}
                </p>
              </div>
              <span class="od-pill" [class]="'od-' + o.status.toLowerCase()">
                {{ statusLabel(o.status) }}
              </span>
            </div>

            <!-- E-Wallet Pending Payment Notice -->
            @if (o.status === 'PENDING' && o.paymentMethod === 'E_WALLET' && o.paymentStatus === 'UNPAID') {
              <div class="alert alert-warning d-flex flex-wrap justify-content-between align-items-center gap-2 rounded-0">
                <span>Đơn hàng đang chờ thanh toán bằng ví điện tử.</span>
                <a class="od-btn primary" [routerLink]="['/checkout/payment', o.id]">Thanh toán ngay</a>
              </div>
            }

            <!-- Products Card -->
            <div class="od-card">
              <div class="od-card-head"><b>Sản phẩm</b></div>

              @for (it of o.items; track it.id) {
                <div class="od-item">
                  <div class="od-thumb">
                    @if (it.imageUrl) {
                      <img [src]="it.imageUrl" [alt]="it.productName" loading="lazy" />
                    } @else {
                      <i class="bi bi-image"></i>
                    }
                  </div>
                  <div>
                    <div class="od-item-name">{{ it.productName }}</div>
                    <div class="od-item-meta">{{ it.color }} / {{ it.size }}</div>
                    <div class="od-item-meta">{{ it.unitPrice | number: '1.0-0' }} ₫ x {{ it.quantity }}</div>
                  </div>
                  <div class="od-item-price fw-semibold">{{ it.lineSubtotal | number: '1.0-0' }} ₫</div>
                </div>
              }

              <div class="px-3 pb-3 pt-2">
                <div class="od-sum-line">
                  <span>Tạm tính</span>
                  <span>{{ o.subtotal | number: '1.0-0' }} ₫</span>
                </div>
                <div class="od-sum-line">
                  <span>Giảm giá @if (o.couponCode) { ({{ o.couponCode }}) }</span>
                  <span>− {{ o.discountAmount | number: '1.0-0' }} ₫</span>
                </div>
                <div class="od-sum-line">
                  <span>Phí vận chuyển</span>
                  <span>{{ o.shippingFee | number: '1.0-0' }} ₫</span>
                </div>
                <div class="od-sum-line total">
                  <span>Tổng thanh toán</span>
                  <span>{{ o.totalAmount | number: '1.0-0' }} ₫</span>
                </div>
              </div>
            </div>

            <!-- Shipping & Payment Cards -->
            <div class="row g-3">
              <div class="col-md-6">
                <div class="acc-card od-info h-100 mb-0">
                  <div class="acc-label mb-2">Giao hàng</div>
                  <p class="fw-semibold">{{ o.recipientName }}</p>
                  <p>{{ o.recipientPhone }}</p>
                  <p>{{ o.shippingAddress }}</p>
                  @if (o.note) {
                    <p class="text-muted small mb-0">Ghi chú: {{ o.note }}</p>
                  }
                </div>
              </div>
              <div class="col-md-6">
                <div class="acc-card od-info h-100 mb-0">
                  <div class="acc-label mb-2">Thanh toán</div>
                  <p>{{ payMethodLabel(o.paymentMethod) }}</p>
                  <p [class.text-success]="o.paymentStatus === 'PAID'" [class.text-danger]="o.paymentStatus === 'FAILED'">
                    {{ payStatusLabel(o.paymentStatus) }}
                  </p>
                  @if (o.paidAt) {
                    <p class="text-muted small mb-0">
                      Thanh toán lúc {{ o.paidAt | date: 'dd/MM/yyyy HH:mm' }}
                    </p>
                  }
                  @if (o.cancelReason) {
                    <p class="text-danger small mb-0">Lý do hủy: {{ o.cancelReason }}</p>
                  }
                </div>
              </div>
            </div>

            @if (o.paymentMethod === 'BANK_TRANSFER' && o.paymentStatus === 'UNPAID' && o.status !== 'CANCELLED' && o.bankQrUrl) {
              <div class="acc-card mt-3 text-center">
                <div class="acc-label mb-2">Quét mã VietQR để hoàn tất chuyển khoản</div>
                <img [src]="o.bankQrUrl" alt="VietQR" class="img-fluid border bg-white p-2" style="max-width: 220px" />
              </div>
            }

            <!-- Actions -->
            <div class="od-actions mt-4">
              <a class="od-btn" routerLink="/orders">
                <i class="bi bi-arrow-left me-1"></i> Danh sách đơn hàng
              </a>
              @if (o.canCancel) {
                <button type="button" class="od-btn danger" (click)="cancelOrder(o)">Hủy đơn</button>
              }
            </div>
          }
        </section>
      </div>
    </div>
  `,
})
export class OrderDetailComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly orderService = inject(OrderService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);

  readonly loading = signal(true);
  readonly order = signal<OrderDetailResponse | null>(null);

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (id) this.load(id);
  }

  load(id: number): void {
    this.loading.set(true);
    this.orderService.getOrderDetail(id).subscribe({
      next: (res) => {
        this.order.set(res);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.toast.error('Không tìm thấy đơn hàng hoặc bạn không có quyền xem.');
      },
    });
  }

  async cancelOrder(o: OrderDetailResponse): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Hủy đơn hàng?',
      message: `Bạn có chắc chắn muốn hủy đơn ${o.orderCode}? Thao tác không thể hoàn tác.`,
      confirmText: 'Hủy đơn',
      cancelText: 'Không hủy',
      variant: 'danger',
    });
    if (!ok) return;

    this.orderService.cancelOrder(o.id, 'Khách hàng tự hủy đơn').subscribe({
      next: (updated) => {
        this.order.set(updated);
        this.toast.success('Đã hủy đơn hàng thành công.');
      },
      error: (err: HttpErrorResponse) =>
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể hủy đơn hàng.'),
    });
  }

  statusLabel(status: string): string {
    switch (status) {
      case 'PENDING':
        return 'Chờ xác nhận';
      case 'CONFIRMED':
        return 'Đã xác nhận';
      case 'SHIPPING':
        return 'Đang giao';
      case 'COMPLETED':
        return 'Hoàn thành';
      case 'CANCELLED':
        return 'Đã hủy';
      default:
        return status;
    }
  }

  payMethodLabel(m: string): string {
    if (m === 'COD') return 'Thanh toán khi nhận hàng (COD)';
    if (m === 'BANK_TRANSFER') return 'Chuyển khoản ngân hàng';
    if (m === 'E_WALLET') return 'Ví điện tử';
    return m;
  }

  payStatusLabel(s: string): string {
    if (s === 'PAID') return 'Đã thanh toán';
    if (s === 'FAILED') return 'Thanh toán thất bại';
    return 'Chưa thanh toán';
  }

  logout(): void {
    this.auth.logout().subscribe(() => {
      this.toast.info('Đã đăng xuất.');
      void this.router.navigate(['/']);
    });
  }
}
