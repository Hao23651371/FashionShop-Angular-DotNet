import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminCouponDto, ApiErrorResponse } from '../../core/models/api.models';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-coupons',
  standalone: true,
  imports: [FormsModule, DecimalPipe],
  template: `
    <div class="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
      <div>
        <h1 class="h4 fw-bold mb-1">Quản lý Mã giảm giá (Coupons)</h1>
        <small class="text-muted">Tạo voucher giảm %, tiền cố định, freeship &amp; xuất báo cáo Excel</small>
      </div>
      <div class="d-flex gap-2">
        <button type="button" class="btn btn-outline-success btn-sm" (click)="exportExcel()">
          <i class="bi bi-file-earmark-excel me-1"></i>Xuất Excel
        </button>
        <button type="button" class="btn btn-dark btn-sm" (click)="openCreate()">
          <i class="bi bi-plus-lg me-1"></i>Tạo mã giảm giá
        </button>
      </div>
    </div>

    <div class="custom-card overflow-hidden">
      <div class="table-responsive">
        <table class="table table-hover align-middle small mb-0">
          <thead class="table-light">
            <tr>
              <th>Mã</th>
              <th>Chương trình</th>
              <th>Loại &amp; Mức giảm</th>
              <th class="text-center">Đã dùng / Tổng</th>
              <th class="text-center">Trạng thái</th>
              <th class="text-end">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            @for (c of coupons(); track c.id) {
              <tr>
                <td class="font-monospace fw-bold">{{ c.code }}</td>
                <td>
                  <div class="fw-semibold">{{ c.name }}</div>
                  <small class="text-muted">{{ c.targetCustomerType }} {{ c.applicableCategoryName ? '• ' + c.applicableCategoryName : '' }}</small>
                </td>
                <td>
                  <span class="badge bg-light text-dark border me-1">{{ c.discountType }}</span>
                  <strong>{{ c.discountValue | number: '1.0-0' }}{{ c.discountType === 'PERCENT' ? '%' : 'đ' }}</strong>
                </td>
                <td class="text-center">{{ c.usedCount }} / {{ c.quantity }}</td>
                <td class="text-center">
                  <span class="badge rounded-pill" [class.bg-success-subtle]="c.computedStatus === 'ACTIVE'" [class.text-success]="c.computedStatus === 'ACTIVE'" [class.bg-secondary-subtle]="c.computedStatus !== 'ACTIVE'" [class.text-secondary]="c.computedStatus !== 'ACTIVE'">
                    {{ c.computedStatus }}
                  </span>
                </td>
                <td class="text-end">
                  <div class="btn-group btn-group-sm">
                    <button type="button" class="btn btn-outline-primary" (click)="toggle(c)">Bật/Tắt</button>
                    <button type="button" class="btn btn-outline-danger" (click)="remove(c)">Xóa</button>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    @if (modalOpen()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content border-0 shadow-lg rounded-4">
            <div class="modal-header border-0 pb-0">
              <h5 class="modal-title fw-bold">Tạo mã giảm giá mới</h5>
              <button type="button" class="btn-close" (click)="modalOpen.set(false)"></button>
            </div>
            <form (ngSubmit)="create()">
              <div class="modal-body small">
                <div class="row g-2 mb-2">
                  <div class="col-5">
                    <label class="form-label fw-semibold">Mã code</label>
                    <input type="text" name="code" class="form-control form-control-sm text-uppercase" [(ngModel)]="form.code" required />
                  </div>
                  <div class="col-7">
                    <label class="form-label fw-semibold">Tên chương trình</label>
                    <input type="text" name="name" class="form-control form-control-sm" [(ngModel)]="form.name" required />
                  </div>
                </div>
                <div class="row g-2 mb-2">
                  <div class="col-4">
                    <label class="form-label fw-semibold">Loại</label>
                    <select name="discountType" class="form-select form-select-sm" [(ngModel)]="form.discountType">
                      <option value="PERCENT">%</option>
                      <option value="FIXED_AMOUNT">Cố định</option>
                      <option value="FREESHIP">Freeship</option>
                    </select>
                  </div>
                  <div class="col-4">
                    <label class="form-label fw-semibold">Mức giảm</label>
                    <input type="number" name="discountValue" class="form-control form-control-sm" [(ngModel)]="form.discountValue" />
                  </div>
                  <div class="col-4">
                    <label class="form-label fw-semibold">Số lượng</label>
                    <input type="number" name="quantity" class="form-control form-control-sm" min="1" [(ngModel)]="form.quantity" />
                  </div>
                </div>
                <div class="row g-2">
                  <div class="col-6">
                    <label class="form-label fw-semibold">Bắt đầu</label>
                    <input type="datetime-local" name="startDate" class="form-control form-control-sm" [(ngModel)]="form.startDate" required />
                  </div>
                  <div class="col-6">
                    <label class="form-label fw-semibold">Kết thúc</label>
                    <input type="datetime-local" name="endDate" class="form-control form-control-sm" [(ngModel)]="form.endDate" required />
                  </div>
                </div>
              </div>
              <div class="modal-footer border-0 pt-0">
                <button type="button" class="btn btn-outline-secondary btn-sm" (click)="modalOpen.set(false)">Hủy</button>
                <button type="submit" class="btn btn-dark btn-sm">Tạo mã</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    }
  `,
})
export class AdminCouponsComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);

  readonly coupons = signal<AdminCouponDto[]>([]);
  readonly modalOpen = signal(false);

  form = {
    code: '',
    name: '',
    discountType: 'PERCENT',
    discountValue: 10,
    quantity: 100,
    perUserLimit: 1,
    targetCustomerType: 'ALL',
    startDate: '',
    endDate: '',
  };

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.admin.getCoupons().subscribe({
      next: (res) => this.coupons.set(res.coupons),
      error: () => this.toast.error('Không thể tải danh sách mã giảm giá.'),
    });
  }

  openCreate(): void {
    const now = new Date();
    const nextMonth = new Date(now.getTime() + 30 * 86400000);
    this.form = {
      code: '',
      name: '',
      discountType: 'PERCENT',
      discountValue: 10,
      quantity: 100,
      perUserLimit: 1,
      targetCustomerType: 'ALL',
      startDate: now.toISOString().slice(0, 16),
      endDate: nextMonth.toISOString().slice(0, 16),
    };
    this.modalOpen.set(true);
  }

  create(): void {
    this.admin.createCoupon(this.form).subscribe({
      next: () => {
        this.modalOpen.set(false);
        this.toast.success('Đã tạo mã giảm giá.');
        this.load();
      },
      error: (err: HttpErrorResponse) => this.toast.error((err.error as ApiErrorResponse)?.message || 'Tạo mã thất bại.'),
    });
  }

  toggle(c: AdminCouponDto): void {
    this.admin.toggleCouponStatus(c.id).subscribe({
      next: () => {
        this.toast.success('Đã cập nhật trạng thái mã.');
        this.load();
      },
      error: () => this.toast.error('Không thể đổi trạng thái mã.'),
    });
  }

  async remove(c: AdminCouponDto): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Xóa mã giảm giá',
      message: `Xóa mã "${c.code}"? (Nếu mã đã có lượt sử dụng sẽ chuyển sang DISABLED).`,
      confirmText: 'Xác nhận',
      variant: 'danger',
    });
    if (!ok) return;
    this.admin.deleteCoupon(c.id).subscribe({
      next: (res) => {
        this.toast.success(res.message || `Đã xử lý (${res.action}).`);
        this.load();
      },
      error: () => this.toast.error('Không thể xóa mã.'),
    });
  }

  exportExcel(): void {
    this.admin.exportCouponsExcel().subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Danh-sach-ma-giam-gia.xlsx`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.toast.error('Không thể xuất file Excel.'),
    });
  }
}
