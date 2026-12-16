import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiErrorResponse } from '../../core/models/api.models';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { OrderStatusBadgeComponent } from '../../shared/components/order-status-badge.component';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-order-detail',
  standalone: true,
  imports: [RouterLink, DecimalPipe, DatePipe, OrderStatusBadgeComponent],
  template: `
    <div class="mb-3">
      <a routerLink="/admin/orders" class="text-decoration-none text-muted small">
        <i class="bi bi-arrow-left me-1"></i>Quay lại danh sách đơn hàng
      </a>
    </div>

    @if (data(); as d) {
      <div class="custom-card p-4 mb-4">
        <div class="d-flex justify-content-between align-items-start flex-wrap gap-3 pb-3 mb-3 border-bottom">
          <div>
            <h1 class="h4 fw-bold mb-1">Đơn hàng {{ d.order.orderCode }}</h1>
            <small class="text-muted">Đặt lúc {{ d.order.createdAt | date: 'dd/MM/yyyy HH:mm' }} • {{ d.customerEmail }}</small>
          </div>
          <div class="d-flex flex-wrap gap-2 align-items-center">
            <app-order-status-badge [status]="d.order.status" />
            @if (d.actions?.canConfirm) {
              <button type="button" class="btn btn-primary btn-sm" (click)="updateStatus('CONFIRMED')">Xác nhận đơn</button>
            }
            @if (d.actions?.canShip) {
              <button type="button" class="btn btn-info text-white btn-sm" (click)="updateStatus('SHIPPING')">Giao hàng</button>
            }
            @if (d.actions?.canComplete) {
              <button type="button" class="btn btn-success btn-sm" (click)="updateStatus('COMPLETED')">Hoàn thành</button>
            }
            @if (d.actions?.canMarkBankPaid) {
              <button type="button" class="btn btn-outline-success btn-sm" (click)="markBankPaid()">Xác nhận đã chuyển khoản</button>
            }
            @if (d.actions?.canMarkCodPaid) {
              <button type="button" class="btn btn-outline-success btn-sm" (click)="markCodPaid()">Xác nhận đã thu COD</button>
            }
            @if (d.actions?.canCancel) {
              <button type="button" class="btn btn-outline-danger btn-sm" (click)="cancelOrder()">Hủy đơn</button>
            }
          </div>
        </div>

        <div class="row g-3 small">
          <div class="col-md-6">
            <strong>Người nhận:</strong> {{ d.order.recipientName }} ({{ d.order.recipientPhone }})<br />
            <strong>Địa chỉ:</strong> {{ d.order.shippingAddress }}
          </div>
          <div class="col-md-6">
            <strong>Phương thức:</strong> {{ d.order.paymentMethod }}<br />
            <strong>Thanh toán:</strong> {{ d.order.paymentStatus }}
          </div>
        </div>
      </div>

      <div class="custom-card p-4">
        <table class="table align-middle small mb-0">
          <thead class="table-light">
            <tr>
              <th>Sản phẩm</th>
              <th>Màu / Size</th>
              <th class="text-end">Đơn giá</th>
              <th class="text-center">SL</th>
              <th class="text-end">Thành tiền</th>
            </tr>
          </thead>
          <tbody>
            @for (item of d.order.items; track item.id) {
              <tr>
                <td class="fw-semibold">{{ item.productName }}</td>
                <td>{{ item.color }} / {{ item.size }}</td>
                <td class="text-end">{{ item.unitPrice | number: '1.0-0' }}đ</td>
                <td class="text-center">{{ item.quantity }}</td>
                <td class="text-end fw-semibold">{{ item.lineSubtotal | number: '1.0-0' }}đ</td>
              </tr>
            }
          </tbody>
        </table>
        <div class="text-end mt-3 pt-3 border-top">
          <div class="small text-muted">Tạm tính: {{ d.order.subtotal | number: '1.0-0' }}đ • Giảm: -{{ d.order.discountAmount | number: '1.0-0' }}đ • Ship: {{ d.order.shippingFee | number: '1.0-0' }}đ</div>
          <div class="h5 fw-bold text-danger mt-1 mb-0">Tổng cộng: {{ d.order.totalAmount | number: '1.0-0' }}đ</div>
        </div>
      </div>
    }
  `,
})
export class AdminOrderDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);

  readonly data = signal<any>(null);
  private orderId = 0;

  ngOnInit(): void {
    this.orderId = Number(this.route.snapshot.paramMap.get('id'));
    if (this.orderId) this.load();
  }

  load(): void {
    this.admin.getOrderDetail(this.orderId).subscribe({
      next: (res) => this.data.set(res),
      error: () => this.toast.error('Không thể tải chi tiết đơn hàng.'),
    });
  }

  updateStatus(status: string): void {
    this.admin.updateOrderStatus(this.orderId, status).subscribe({
      next: (res) => {
        this.data.set(res);
        this.toast.success(`Đã chuyển trạng thái đơn sang ${status}.`);
      },
      error: (err: HttpErrorResponse) => this.toast.error((err.error as ApiErrorResponse)?.message || 'Cập nhật thất bại.'),
    });
  }

  markBankPaid(): void {
    this.admin.markBankPaid(this.orderId).subscribe({
      next: (res) => {
        this.data.set(res);
        this.toast.success('Đã xác nhận nhận chuyển khoản.');
      },
      error: (err: HttpErrorResponse) => this.toast.error((err.error as ApiErrorResponse)?.message || 'Thao tác thất bại.'),
    });
  }

  markCodPaid(): void {
    this.admin.markCodPaid(this.orderId).subscribe({
      next: (res) => {
        this.data.set(res);
        this.toast.success('Đã xác nhận thu tiền COD.');
      },
      error: (err: HttpErrorResponse) => this.toast.error((err.error as ApiErrorResponse)?.message || 'Thao tác thất bại.'),
    });
  }

  async cancelOrder(): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Hủy đơn hàng (Quản trị)',
      message: 'Hủy đơn hàng này và tự động hoàn kho + hoàn lượt mã giảm giá?',
      confirmText: 'Hủy đơn',
      variant: 'danger',
    });
    if (!ok) return;
    this.admin.updateOrderStatus(this.orderId, 'CANCELLED', 'Admin hủy đơn').subscribe({
      next: (res) => {
        this.data.set(res);
        this.toast.success('Đã hủy đơn hàng.');
      },
      error: (err: HttpErrorResponse) => this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể hủy đơn.'),
    });
  }
}
