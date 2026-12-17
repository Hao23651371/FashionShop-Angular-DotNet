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
  templateUrl: './admin-order-detail.component.html',
  styleUrl: './admin-order-detail.component.css',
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
      error: (err: HttpErrorResponse) =>
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Cập nhật thất bại.'),
    });
  }

  markBankPaid(): void {
    this.admin.markBankPaid(this.orderId).subscribe({
      next: (res) => {
        this.data.set(res);
        this.toast.success('Đã xác nhận nhận chuyển khoản.');
      },
      error: (err: HttpErrorResponse) =>
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Thao tác thất bại.'),
    });
  }

  markCodPaid(): void {
    this.admin.markCodPaid(this.orderId).subscribe({
      next: (res) => {
        this.data.set(res);
        this.toast.success('Đã xác nhận thu tiền COD.');
      },
      error: (err: HttpErrorResponse) =>
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Thao tác thất bại.'),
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
      error: (err: HttpErrorResponse) =>
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể hủy đơn.'),
    });
  }
}
