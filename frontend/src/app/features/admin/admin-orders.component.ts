import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { OrderDetailResponse } from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';
import { OrderStatusBadgeComponent } from '../../shared/components/order-status-badge.component';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-orders',
  standalone: true,
  imports: [FormsModule, RouterLink, DecimalPipe, DatePipe, OrderStatusBadgeComponent],
  template: `
    <div class="mb-4">
      <h1 class="h4 fw-bold mb-1">Quản lý Đơn hàng</h1>
      <small class="text-muted">Theo dõi, xử lý trạng thái tuyến tính và xác nhận thanh toán COD / Chuyển khoản</small>
    </div>

    <div class="custom-card p-3 mb-4">
      <div class="row g-2">
        <div class="col-md-3">
          <input type="search" class="form-control form-control-sm" [(ngModel)]="q" (keyup.enter)="load()" placeholder="Mã đơn, tên, SĐT..." />
        </div>
        <div class="col-6 col-md-2">
          <select class="form-select form-select-sm" [(ngModel)]="status" (ngModelChange)="load()">
            <option value="">Tất cả trạng thái</option>
            <option value="PENDING">Chờ xác nhận</option>
            <option value="CONFIRMED">Đã xác nhận</option>
            <option value="SHIPPING">Đang giao</option>
            <option value="COMPLETED">Hoàn thành</option>
            <option value="CANCELLED">Đã hủy</option>
          </select>
        </div>
        <div class="col-6 col-md-2">
          <select class="form-select form-select-sm" [(ngModel)]="payment" (ngModelChange)="load()">
            <option value="">Mọi thanh toán</option>
            <option value="COD">COD</option>
            <option value="BANK_TRANSFER">Chuyển khoản</option>
            <option value="E_WALLET">Ví điện tử</option>
          </select>
        </div>
        <div class="col-6 col-md-2">
          <input type="date" class="form-control form-control-sm" [(ngModel)]="from" (ngModelChange)="load()" />
        </div>
        <div class="col-6 col-md-2">
          <input type="date" class="form-control form-control-sm" [(ngModel)]="to" (ngModelChange)="load()" />
        </div>
        <div class="col-md-1">
          <button type="button" class="btn btn-dark btn-sm w-100" (click)="load()">Lọc</button>
        </div>
      </div>
    </div>

    <div class="custom-card overflow-hidden">
      <div class="table-responsive">
        <table class="table table-hover align-middle small mb-0">
          <thead class="table-light">
            <tr>
              <th>Mã đơn</th>
              <th>Khách hàng</th>
              <th>Ngày tạo</th>
              <th>Thanh toán</th>
              <th class="text-end">Tổng tiền</th>
              <th class="text-center">Trạng thái</th>
              <th class="text-end">Chi tiết</th>
            </tr>
          </thead>
          <tbody>
            @if (loading()) {
              <tr><td colspan="7" class="text-center py-4 text-muted">Đang tải...</td></tr>
            } @else if (orders().length === 0) {
              <tr><td colspan="7" class="text-center py-4 text-muted">Không có đơn hàng nào.</td></tr>
            } @else {
              @for (o of orders(); track o.id) {
                <tr>
                  <td class="font-monospace fw-bold">{{ o.orderCode }}</td>
                  <td>
                    <div class="fw-semibold">{{ o.recipientName }}</div>
                    <small class="text-muted">{{ o.recipientPhone }}</small>
                  </td>
                  <td>{{ o.createdAt | date: 'dd/MM/yyyy HH:mm' }}</td>
                  <td>
                    <div>{{ o.paymentMethod }}</div>
                    <small [class.text-success]="o.paymentStatus === 'PAID'" [class.text-danger]="o.paymentStatus === 'FAILED'" [class.text-muted]="o.paymentStatus === 'UNPAID'">
                      {{ o.paymentStatus }}
                    </small>
                  </td>
                  <td class="text-end fw-bold">{{ o.totalAmount | number: '1.0-0' }}đ</td>
                  <td class="text-center"><app-order-status-badge [status]="o.status" /></td>
                  <td class="text-end">
                    <a [routerLink]="['/admin/orders', o.id]" class="btn btn-outline-dark btn-sm">Xử lý</a>
                  </td>
                </tr>
              }
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class AdminOrdersComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly orders = signal<OrderDetailResponse[]>([]);
  q = '';
  status = '';
  payment = '';
  from = '';
  to = '';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.admin.getOrders({ q: this.q, status: this.status, payment: this.payment, from: this.from, to: this.to }).subscribe({
      next: (res) => {
        this.orders.set(res.orders);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.toast.error('Không thể tải danh sách đơn hàng.');
      },
    });
  }
}
