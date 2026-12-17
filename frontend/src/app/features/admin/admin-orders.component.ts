import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { OrderDetailResponse } from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';
import { OrderStatusBadgeComponent } from '../../shared/components/order-status-badge.component';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-orders',
  standalone: true,
  imports: [FormsModule, RouterLink, DecimalPipe, DatePipe, OrderStatusBadgeComponent],
  templateUrl: './admin-orders.component.html',
  styleUrl: './admin-orders.component.css',
})
export class AdminOrdersComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly orders = signal<OrderDetailResponse[]>([]);
  readonly counts = signal<Record<string, number>>({});

  q = '';
  status = '';
  payment = '';
  from = '';
  to = '';

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((params) => {
      const st = params.get('status');
      if (st) this.status = st;
      this.load();
    });
  }

  reset(): void {
    this.q = '';
    this.status = '';
    this.payment = '';
    this.from = '';
    this.to = '';
    this.load();
  }

  quickFilterStatus(st: string): void {
    this.status = this.status === st ? '' : st;
    this.load();
  }

  load(): void {
    if (this.from && this.to && this.from > this.to) {
      this.toast.warning('Khoảng ngày không hợp lệ.');
      return;
    }
    this.loading.set(true);
    this.admin
      .getOrders({
        q: this.q,
        status: this.status,
        payment: this.payment,
        from: this.from,
        to: this.to,
      })
      .subscribe({
        next: (res) => {
          this.counts.set(res.counts || {});
          this.orders.set(res.orders || []);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.toast.error('Không thể tải danh sách đơn hàng.');
        },
      });
  }
}
