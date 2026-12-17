import { DatePipe, DecimalPipe, isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminCouponDto, ApiErrorResponse } from '../../core/models/api.models';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-coupons',
  standalone: true,
  imports: [FormsModule, DecimalPipe, DatePipe],
  templateUrl: './admin-coupons.component.html',
  styleUrl: './admin-coupons.component.css',
})
export class AdminCouponsComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly coupons = signal<AdminCouponDto[]>([]);
  readonly statusTab = signal<'ALL' | 'ACTIVE' | 'UPCOMING' | 'PAUSED' | 'EXPIRED'>('ALL');
  readonly modalOpen = signal(false);
  readonly editingId = signal<number | null>(null);

  searchKeyword = signal('');
  typeFilter = signal('');

  form: any = {
    code: '',
    categoryId: null,
    description: '',
    name: '',
    discountType: 'PERCENT',
    discountValue: 10,
    maxDiscount: null,
    minOrderValue: null,
    quantity: 100,
    perUserLimit: 1,
    targetCustomerType: 'ALL',
    startDate: '',
    endDate: '',
  };

  readonly activeCount = computed(
    () => this.coupons().filter((c) => c.computedStatus === 'ACTIVE').length,
  );
  readonly totalUsedCount = computed(() =>
    this.coupons().reduce((sum, c) => sum + (c.usedCount || 0), 0),
  );
  readonly totalDiscountAmount = computed(() =>
    this.coupons().reduce((sum, c) => sum + (c.totalDiscountAmount || 0), 0),
  );

  readonly filteredCoupons = computed(() => {
    const tab = this.statusTab();
    const q = this.searchKeyword().trim().toLowerCase();
    const t = this.typeFilter();
    return this.coupons().filter((c) => {
      if (tab !== 'ALL' && c.computedStatus !== tab) return false;
      if (t && c.discountType !== t) return false;
      if (q && !c.code.toLowerCase().includes(q) && !c.name.toLowerCase().includes(q)) return false;
      return true;
    });
  });

  readonly categories = signal<{ id: number; name: string }[]>([]);
  readonly revenue = signal(0);
  ngOnInit(): void {
    this.admin.getProductFormMeta('edit').subscribe({
      next: (res) => this.categories.set(res.categories),
      error: () => this.toast.error('Không tải được danh mục.'),
    });
    this.load();
  }

  countByStatus(st: string): number {
    return this.coupons().filter((c) => c.computedStatus === st).length;
  }

  usagePercent(c: AdminCouponDto): number {
    if (!c.quantity) return 0;
    return Math.min(100, Math.round(((c.usedCount || 0) / c.quantity) * 100));
  }

  discountTypeLabel(t: string): string {
    if (t === 'PERCENT') return 'Giảm theo %';
    if (t === 'FREESHIP') return 'Miễn phí ship';
    return 'Giảm tiền cố định';
  }

  statusLabel(st: string): string {
    switch (st) {
      case 'ACTIVE':
        return 'Đang hoạt động';
      case 'UPCOMING':
        return 'Sắp diễn ra';
      case 'PAUSED':
        return 'Tạm dừng';
      default:
        return 'Hết hạn';
    }
  }

  statusPillClass(st: string): string {
    switch (st) {
      case 'ACTIVE':
        return 'status-active';
      case 'UPCOMING':
        return 'status-upcoming';
      case 'PAUSED':
        return 'status-paused';
      default:
        return 'status-expired';
    }
  }

  load(): void {
    this.admin.getCoupons().subscribe({
      next: (res) => {
        this.coupons.set(res.coupons || []);
        this.revenue.set(res.stats.totalRevenueGenerated);
      },
      error: () => this.toast.error('Không thể tải danh sách mã giảm giá.'),
    });
  }

  async copyCode(code: string) {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      this.toast.error('Không sao chép được mã.');
      return;
    }
    this.toast.success(`Đã sao chép mã ${code}`);
  }

  openCreate(): void {
    const now = new Date(Date.now() + 7 * 3600000);
    const nextMonth = new Date(now.getTime() + 30 * 86400000);
    this.editingId.set(null);
    this.form = {
      code: '',
      categoryId: null,
      description: '',
      name: '',
      discountType: 'PERCENT',
      discountValue: 10,
      maxDiscount: null,
      minOrderValue: null,
      quantity: 100,
      perUserLimit: 1,
      targetCustomerType: 'ALL',
      startDate: now.toISOString().slice(0, 16),
      endDate: nextMonth.toISOString().slice(0, 16),
    };
    this.modalOpen.set(true);
  }

  openEdit(c: AdminCouponDto): void {
    this.editingId.set(c.id);
    this.form = {
      code: c.code,
      categoryId: c.applicableCategoryId,
      description: c.description,
      name: c.name,
      discountType: c.discountType,
      discountValue: c.discountValue,
      maxDiscount: c.maxDiscount,
      minOrderValue: c.minOrderValue,
      quantity: c.quantity,
      perUserLimit: c.perUserLimit,
      targetCustomerType: c.targetCustomerType,
      startDate: c.startDate ? c.startDate.slice(0, 16) : '',
      endDate: c.endDate ? c.endDate.slice(0, 16) : '',
    };
    this.modalOpen.set(true);
  }

  save(): void {
    const id = this.editingId();
    const req$ = id ? this.admin.updateCoupon(id, this.form) : this.admin.createCoupon(this.form);
    req$.subscribe({
      next: () => {
        this.modalOpen.set(false);
        this.toast.success(id ? 'Đã cập nhật mã giảm giá.' : 'Đã tạo mã giảm giá.');
        this.load();
      },
      error: (err: HttpErrorResponse) =>
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Lưu mã thất bại.'),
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
      message: `Xóa mã "${c.code}"? (Nếu mã đã có lượt sử dụng sẽ chuyển sang tạm dừng).`,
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
        if (isPlatformBrowser(this.platformId)) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `Danh-sach-ma-giam-gia.xlsx`;
          a.click();
          URL.revokeObjectURL(url);
        }
      },
      error: () => this.toast.error('Không thể xuất file Excel.'),
    });
  }
}
