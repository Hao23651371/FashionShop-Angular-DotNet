import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiErrorResponse, OrderDetailResponse } from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';
import { OrderStatusBadgeComponent } from '../../shared/components/order-status-badge.component';
import { OrderService } from './order.service';

@Component({
  selector: 'app-order-detail',
  standalone: true,
  imports: [RouterLink, FormsModule, DecimalPipe, DatePipe, OrderStatusBadgeComponent],
  template: `
    <div class="container py-4 py-md-5" style="max-width: 960px">
      <div class="mb-3">
        <a routerLink="/orders" class="text-decoration-none text-muted small">
          <i class="bi bi-arrow-left me-1"></i>Quay lại danh sách đơn hàng
        </a>
      </div>

      @if (loading()) {
        <div class="custom-card p-5 text-center text-muted">
          <div class="spinner-border spinner-border-sm me-2"></div>Đang tải chi tiết đơn hàng...
        </div>
      } @else if (order(); as o) {
        <div class="custom-card p-4 mb-4">
          <div class="d-flex justify-content-between align-items-start flex-wrap gap-3 pb-3 mb-3 border-bottom">
            <div>
              <h1 class="h4 fw-bold brand-font mb-1">Đơn hàng {{ o.orderCode }}</h1>
              <div class="small text-muted">Đặt lúc {{ o.createdAt | date: 'dd/MM/yyyy HH:mm' }}</div>
            </div>
            <div class="d-flex align-items-center gap-2">
              <app-order-status-badge [status]="o.status" />
              @if (o.paymentMethod === 'E_WALLET' && o.paymentStatus === 'UNPAID' && o.status === 'PENDING') {
                <a [routerLink]="['/checkout/payment', o.id]" class="btn btn-primary btn-sm">
                  Thanh toán Ví điện tử
                </a>
              }
              @if (o.canCancel) {
                <button type="button" class="btn btn-outline-danger btn-sm" (click)="cancelModalOpen.set(true)">
                  Hủy đơn hàng
                </button>
              }
            </div>
          </div>

          @if (o.status === 'CANCELLED' && o.cancelReason) {
            <div class="alert alert-danger small py-2 mb-3">
              <strong>Lý do hủy:</strong> {{ o.cancelReason }}
            </div>
          }

          <div class="row g-4 small">
            <div class="col-md-6">
              <div class="fw-bold text-uppercase text-muted mb-2">Thông tin giao hàng</div>
              <div class="fw-semibold">{{ o.recipientName }} • {{ o.recipientPhone }}</div>
              <div class="text-muted">{{ o.shippingAddress }}</div>
              @if (o.note) {
                <div class="text-muted mt-1">Ghi chú: {{ o.note }}</div>
              }
            </div>
            <div class="col-md-6">
              <div class="fw-bold text-uppercase text-muted mb-2">Thanh toán</div>
              <div>Phương thức: <strong>{{ o.paymentMethod }}</strong></div>
              <div>Trạng thái tiền: <strong>{{ o.paymentStatus }}</strong></div>
              @if (o.paidAt) {
                <div class="text-success">Đã thanh toán lúc {{ o.paidAt | date: 'dd/MM/yyyy HH:mm' }}</div>
              }
            </div>
          </div>

          @if (o.paymentMethod === 'BANK_TRANSFER' && o.paymentStatus === 'UNPAID' && o.status !== 'CANCELLED' && o.bankQrUrl) {
            <div class="mt-4 p-3 bg-light border rounded-3 text-center">
              <div class="small fw-semibold mb-2">Quét mã VietQR để hoàn tất thanh toán chuyển khoản</div>
              <img [src]="o.bankQrUrl" alt="VietQR" class="img-fluid rounded border bg-white p-2" style="max-width: 220px" />
            </div>
          }
        </div>

        <!-- Items -->
        <div class="custom-card p-4">
          <h2 class="h6 fw-bold text-uppercase mb-3">Sản phẩm đã đặt</h2>
          <div class="table-responsive">
            <table class="table align-middle small mb-0">
              <thead class="table-light">
                <tr>
                  <th>Sản phẩm</th>
                  <th>Phân loại</th>
                  <th class="text-end">Đơn giá</th>
                  <th class="text-center">SL</th>
                  <th class="text-end">Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                @for (item of o.items; track item.id) {
                  <tr>
                    <td class="fw-semibold">{{ item.productName }}</td>
                    <td class="text-muted">{{ item.color }} / {{ item.size }}</td>
                    <td class="text-end">{{ item.unitPrice | number: '1.0-0' }}đ</td>
                    <td class="text-center">{{ item.quantity }}</td>
                    <td class="text-end fw-semibold">{{ item.lineSubtotal | number: '1.0-0' }}đ</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <div class="border-top mt-3 pt-3 ms-auto" style="max-width: 320px">
            <div class="d-flex justify-content-between small mb-1">
              <span class="text-muted">Tạm tính</span>
              <span>{{ o.subtotal | number: '1.0-0' }}đ</span>
            </div>
            <div class="d-flex justify-content-between small mb-1">
              <span class="text-muted">Giảm giá {{ o.couponCode ? '(' + o.couponCode + ')' : '' }}</span>
              <span class="text-success">-{{ o.discountAmount | number: '1.0-0' }}đ</span>
            </div>
            <div class="d-flex justify-content-between small mb-2">
              <span class="text-muted">Phí vận chuyển</span>
              <span>{{ o.shippingFee | number: '1.0-0' }}đ</span>
            </div>
            <div class="d-flex justify-content-between fw-bold border-top pt-2">
              <span>Tổng thanh toán</span>
              <span class="text-danger fs-5">{{ o.totalAmount | number: '1.0-0' }}đ</span>
            </div>
          </div>
        </div>
      }
    </div>

    <!-- Self-cancel Modal -->
    @if (cancelModalOpen()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content border-0 shadow-lg rounded-4">
            <div class="modal-header border-0 pb-0">
              <h5 class="modal-title fw-bold">Hủy đơn hàng</h5>
              <button type="button" class="btn-close" (click)="cancelModalOpen.set(false)"></button>
            </div>
            <div class="modal-body">
              <p class="small text-muted">
                Bạn chỉ có thể tự hủy khi đơn đang ở trạng thái <strong>Chờ xác nhận</strong>. Tồn kho và lượt mã giảm giá sẽ được hoàn lại tự động.
              </p>
              <textarea
                rows="2"
                class="form-control"
                [(ngModel)]="cancelReason"
                placeholder="Nhập lý do hủy đơn (tùy chọn)..."
              ></textarea>
            </div>
            <div class="modal-footer border-0 pt-0">
              <button type="button" class="btn btn-outline-secondary btn-sm" (click)="cancelModalOpen.set(false)">Đóng</button>
              <button type="button" class="btn btn-danger btn-sm" [disabled]="cancelling()" (click)="submitCancel()">
                @if (cancelling()) { Đang hủy... } @else { Xác nhận hủy đơn }
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class OrderDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly orderService = inject(OrderService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly order = signal<OrderDetailResponse | null>(null);
  readonly cancelModalOpen = signal(false);
  readonly cancelling = signal(false);
  cancelReason = '';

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

  submitCancel(): void {
    const o = this.order();
    if (!o) return;
    this.cancelling.set(true);
    this.orderService.cancelOrder(o.id, this.cancelReason).subscribe({
      next: (updated) => {
        this.cancelling.set(false);
        this.cancelModalOpen.set(false);
        this.order.set(updated);
        this.toast.success('Đã hủy đơn hàng thành công.');
      },
      error: (err: HttpErrorResponse) => {
        this.cancelling.set(false);
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể hủy đơn hàng.');
      },
    });
  }
}
