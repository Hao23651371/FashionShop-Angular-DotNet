import { Component, computed, input } from '@angular/core';
import { OrderStatus } from '../../core/models/enums';

const STATUS_META: Record<string, { label: string; badgeClass: string }> = {
  PENDING: { label: 'Chờ xác nhận', badgeClass: 'bg-warning-subtle text-warning-emphasis border border-warning-subtle' },
  CONFIRMED: { label: 'Đã xác nhận', badgeClass: 'bg-info-subtle text-info-emphasis border border-info-subtle' },
  SHIPPING: { label: 'Đang giao hàng', badgeClass: 'bg-primary-subtle text-primary-emphasis border border-primary-subtle' },
  COMPLETED: { label: 'Hoàn thành', badgeClass: 'bg-success-subtle text-success-emphasis border border-success-subtle' },
  CANCELLED: { label: 'Đã hủy', badgeClass: 'bg-danger-subtle text-danger-emphasis border border-danger-subtle' },
};

@Component({
  selector: 'app-order-status-badge',
  standalone: true,
  template: `
    <span class="badge rounded-pill px-3 py-2 fw-semibold" [class]="meta().badgeClass">
      {{ meta().label }}
    </span>
  `,
})
export class OrderStatusBadgeComponent {
  readonly status = input.required<OrderStatus | string>();

  readonly meta = computed(() => {
    const key = this.status().toUpperCase();
    return STATUS_META[key] ?? { label: this.status(), badgeClass: 'bg-secondary-subtle text-secondary' };
  });
}
