import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ApiErrorResponse, OrderDetailResponse } from '../../core/models/api.models';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { OrderService } from './order.service';

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [RouterLink, DecimalPipe, DatePipe],
  template: `
    <div class="container py-4 py-md-5 orders-page">
      <!-- Breadcrumb -->
      <nav aria-label="breadcrumb" class="mb-3">
        <ol class="breadcrumb fs-7 mb-0">
          <li class="breadcrumb-item"><a routerLink="/" class="text-decoration-none text-muted">Trang chủ</a></li>
          <li class="breadcrumb-item"><a routerLink="/account" class="text-decoration-none text-muted">Tài khoản</a></li>
          <li class="breadcrumb-item active text-dark" aria-current="page">Đơn hàng của tôi</li>
        </ol>
      </nav>

      <div class="row g-4">
        <!-- LEFT ACCOUNT SIDEBAR (1:1 legacy orders.html) -->
        <aside class="col-lg-3">
          <div class="acc-card acc-menu">
            <div class="acc-label mb-2 pb-2 border-bottom">Danh mục tài khoản</div>
            <a routerLink="/account"><i class="bi bi-person"></i> Thông tin cá nhân</a>
            <a routerLink="/orders" class="active">
              <i class="bi bi-bag-check"></i> Đơn hàng của tôi
              @if (totalCount() > 0) {
                <span class="count">{{ totalCount() }}</span>
              }
            </a>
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
          <div class="mb-3 pb-2 border-bottom">
            <h1 class="acc-title mb-1">
              Đơn hàng của tôi
              <small class="text-muted fs-6">({{ totalCount() }} đơn)</small>
            </h1>
            <p class="acc-subtitle">Theo dõi trạng thái, xem chi tiết và hủy đơn đang chờ xác nhận.</p>
          </div>

          <!-- Status Tabs -->
          <div class="od-tabs">
            <button type="button" [class.active]="currentTab() === 'all'" (click)="selectTab('all')">
              Tất cả <span class="n">{{ totalCount() }}</span>
            </button>
            <button type="button" [class.active]="currentTab() === 'pending'" (click)="selectTab('pending')">
              Chờ xác nhận <span class="n">{{ tabCounts()['pending'] }}</span>
            </button>
            <button type="button" [class.active]="currentTab() === 'confirmed'" (click)="selectTab('confirmed')">
              Đã xác nhận <span class="n">{{ tabCounts()['confirmed'] }}</span>
            </button>
            <button type="button" [class.active]="currentTab() === 'shipping'" (click)="selectTab('shipping')">
              Đang giao <span class="n">{{ tabCounts()['shipping'] }}</span>
            </button>
            <button type="button" [class.active]="currentTab() === 'completed'" (click)="selectTab('completed')">
              Hoàn thành <span class="n">{{ tabCounts()['completed'] }}</span>
            </button>
            <button type="button" [class.active]="currentTab() === 'cancelled'" (click)="selectTab('cancelled')">
              Đã hủy <span class="n">{{ tabCounts()['cancelled'] }}</span>
            </button>
          </div>

          @if (loading()) {
            <div class="od-empty">
              <div class="spinner-border spinner-border-sm me-2"></div>Đang tải danh sách đơn hàng...
            </div>
          } @else if (orders().length === 0) {
            <div class="od-empty">
              <i class="bi bi-inbox"></i>
              <div>Chưa có đơn hàng nào.</div>
              <a routerLink="/shop" class="od-btn primary mt-3">Tiếp tục mua sắm</a>
            </div>
          } @else {
            @for (o of orders(); track o.id) {
              <div class="od-card">
                <div class="od-card-head">
                  <div>
                    <a class="od-code" [routerLink]="['/orders', o.id]">{{ o.orderCode }}</a>
                    <span class="od-date">{{ o.createdAt | date: 'dd/MM/yyyy HH:mm' }}</span>
                  </div>
                  <span class="od-pill" [class]="statusPillClass(o.status)">
                    {{ statusLabel(o.status) }}
                  </span>
                </div>

                @for (it of o.items; track it.id) {
                  <a class="od-item text-decoration-none" [routerLink]="['/orders', o.id]">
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
                      <div class="od-item-meta">x{{ it.quantity }}</div>
                    </div>
                    <div class="od-item-price text-dark">{{ it.unitPrice | number: '1.0-0' }} ₫</div>
                  </a>
                }

                <div class="od-card-foot">
                  <div class="od-total">
                    <span>{{ payMethodLabel(o.paymentMethod) }}</span>
                    <span class="mx-1">·</span>
                    <span
                      [class.text-success]="o.paymentStatus === 'PAID'"
                      [class.text-danger]="o.paymentStatus === 'FAILED'"
                    >
                      {{ payStatusLabel(o.paymentStatus) }}
                    </span>
                    <br />
                    Thành tiền:
                    <b>{{ o.totalAmount | number: '1.0-0' }} ₫</b>
                  </div>

                  <div class="od-actions">
                    @if (o.status === 'PENDING' && o.paymentMethod === 'E_WALLET' && o.paymentStatus === 'UNPAID') {
                      <a class="od-btn primary" [routerLink]="['/checkout/payment', o.id]">Thanh toán ngay</a>
                    }
                    <a class="od-btn" [routerLink]="['/orders', o.id]">Xem chi tiết</a>
                    @if (o.canCancel) {
                      <button type="button" class="od-btn danger" (click)="cancelOrder(o)">Hủy đơn</button>
                    }
                  </div>
                </div>
              </div>
            }
          }
        </section>
      </div>
    </div>
  `,
})
export class OrdersComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly orderService = inject(OrderService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);

  readonly loading = signal(true);
  readonly currentTab = signal('all');
  readonly orders = signal<OrderDetailResponse[]>([]);
  readonly totalCount = signal(0);
  readonly tabCounts = signal<Record<string, number>>({});

  ngOnInit(): void {
    this.load('all');
  }

  selectTab(tab: string): void {
    this.currentTab.set(tab);
    this.load(tab);
  }

  load(tab: string): void {
    this.loading.set(true);
    this.orderService.getMyOrders(tab).subscribe({
      next: (res) => {
        this.orders.set(res.orders || []);
        this.totalCount.set(res.totalCount ?? 0);
        this.tabCounts.set(res.tabCounts || {});
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.toast.error('Không thể tải danh sách đơn hàng.');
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
      next: () => {
        this.toast.success(`Đã hủy đơn hàng ${o.orderCode}.`);
        this.load(this.currentTab());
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

  statusPillClass(status: string): string {
    return `od-${status.toLowerCase()}`;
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
