import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OrderDetailResponse } from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';
import { OrderStatusBadgeComponent } from '../../shared/components/order-status-badge.component';
import { OrderService } from './order.service';

const ORDER_TABS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'pending', label: 'Chờ xác nhận' },
  { key: 'confirmed', label: 'Đã xác nhận' },
  { key: 'shipping', label: 'Đang giao' },
  { key: 'completed', label: 'Hoàn thành' },
  { key: 'cancelled', label: 'Đã hủy' },
];

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [RouterLink, DecimalPipe, DatePipe, OrderStatusBadgeComponent],
  template: `
    <div class="container py-4 py-md-5">
      <h1 class="h3 fw-bold brand-font mb-4">Đơn hàng của tôi</h1>

      <!-- Status Tabs -->
      <ul class="nav nav-pills gap-2 mb-4">
        @for (t of tabs; track t.key) {
          <li class="nav-item">
            <button
              type="button"
              class="nav-link btn-sm"
              [class.active]="currentTab() === t.key"
              [class.bg-dark]="currentTab() === t.key"
              [class.text-dark]="currentTab() !== t.key"
              (click)="selectTab(t.key)"
            >
              {{ t.label }}
              @if (tabCounts()[t.key] !== undefined) {
                <span class="badge bg-secondary-subtle text-dark ms-1">{{ tabCounts()[t.key] }}</span>
              }
            </button>
          </li>
        }
      </ul>

      @if (loading()) {
        <div class="custom-card p-5 text-center text-muted">
          <div class="spinner-border spinner-border-sm me-2"></div>Đang tải đơn hàng...
        </div>
      } @else if (orders().length === 0) {
        <div class="custom-card p-5 text-center">
          <i class="bi bi-box-seam display-4 text-muted d-block mb-3"></i>
          <h5 class="fw-bold mb-2">Chưa có đơn hàng nào</h5>
          <p class="text-muted small mb-4">Các đơn hàng bạn đã đặt sẽ hiển thị tại đây.</p>
          <a routerLink="/shop" class="btn btn-dark-custom btn-sm">Mua sắm ngay</a>
        </div>
      } @else {
        <div class="d-flex flex-column gap-3">
          @for (order of orders(); track order.id) {
            <div class="custom-card p-4">
              <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 pb-3 mb-3 border-bottom">
                <div>
                  <span class="fw-bold font-monospace">{{ order.orderCode }}</span>
                  <span class="text-muted small ms-2">{{ order.createdAt | date: 'dd/MM/yyyy HH:mm' }}</span>
                </div>
                <app-order-status-badge [status]="order.status" />
              </div>

              <div class="d-flex flex-column gap-2 mb-3">
                @for (item of order.items.slice(0, 3); track item.id) {
                  <div class="d-flex justify-content-between align-items-center small">
                    <div>
                      <span class="fw-semibold">{{ item.productName }}</span>
                      <span class="text-muted ms-2">({{ item.color }} / {{ item.size }} × {{ item.quantity }})</span>
                    </div>
                    <span>{{ item.lineSubtotal | number: '1.0-0' }}đ</span>
                  </div>
                }
                @if (order.items.length > 3) {
                  <small class="text-muted">+ {{ order.items.length - 3 }} sản phẩm khác...</small>
                }
              </div>

              <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 pt-2 border-top">
                <div class="small text-muted">
                  Thanh toán: <strong>{{ order.paymentMethod }}</strong> ({{ order.paymentStatus }})
                </div>
                <div class="d-flex align-items-center gap-3">
                  <div>
                    <span class="small text-muted me-2">Tổng cộng:</span>
                    <span class="h6 fw-bold text-danger mb-0">{{ order.totalAmount | number: '1.0-0' }}đ</span>
                  </div>
                  <a [routerLink]="['/orders', order.id]" class="btn btn-outline-dark btn-sm">Xem chi tiết</a>
                </div>
              </div>
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class OrdersComponent implements OnInit {
  private readonly orderService = inject(OrderService);
  private readonly toast = inject(ToastService);

  readonly tabs = ORDER_TABS;
  readonly currentTab = signal('all');
  readonly loading = signal(true);
  readonly orders = signal<OrderDetailResponse[]>([]);
  readonly tabCounts = signal<Record<string, number>>({});

  ngOnInit(): void {
    this.load('all');
  }

  selectTab(tab: string): void {
    this.currentTab.set(tab);
    this.load(tab);
  }

  load(status: string): void {
    this.loading.set(true);
    this.orderService.getMyOrders(status).subscribe({
      next: (res) => {
        this.orders.set(res.orders);
        this.tabCounts.set(res.tabCounts || {});
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.toast.error('Không thể tải danh sách đơn hàng.');
      },
    });
  }
}
