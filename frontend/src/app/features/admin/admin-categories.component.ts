import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminCategoryDto, ApiErrorResponse } from '../../core/models/api.models';
import { CategoryStatus } from '../../core/models/enums';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { PaginationComponent } from '../../shared/components/pagination.component';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-categories',
  standalone: true,
  imports: [FormsModule, RouterLink, PaginationComponent],
  templateUrl: './admin-categories.component.html',
  styleUrl: './admin-categories.component.css',
})
export class AdminCategoriesComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);

  readonly loading = signal(true);
  readonly items = signal<AdminCategoryDto[]>([]);
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly totalItems = signal(0);
  readonly stats = signal({ total: 0, visible: 0, hidden: 0, products: 0 });

  keyword = '';
  statusFilter = '';

  readonly modalOpen = signal(false);
  readonly editingId = signal<number | null>(null);
  form: { name: string; status: CategoryStatus } = { name: '', status: 'VISIBLE' };

  ngOnInit(): void {
    this.load(1);
  }

  formatCode(id: number): string {
    return String(id).padStart(3, '0');
  }

  resetFilters(): void {
    this.keyword = '';
    this.statusFilter = '';
    this.load(1);
  }

  load(p: number): void {
    this.loading.set(true);
    this.admin
      .getCategories({ page: p, pageSize: 10, keyword: this.keyword, status: this.statusFilter })
      .subscribe({
        next: (res) => {
          this.items.set(res.paged.items);
          this.page.set(res.paged.page);
          this.totalPages.set(res.paged.totalPages);
          this.totalItems.set(res.paged.totalItems);
          this.stats.set({
            total: res.categoryCount,
            visible: res.visibleCategoryCount,
            hidden: res.hiddenCategoryCount,
            products: res.totalCategorizedProducts,
          });
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.toast.error('Không thể tải danh mục.');
        },
      });
  }

  openModal(cat?: AdminCategoryDto): void {
    this.editingId.set(cat?.id ?? null);
    this.form = { name: cat?.name ?? '', status: cat?.status ?? 'VISIBLE' };
    this.modalOpen.set(true);
  }

  save(): void {
    const id = this.editingId();
    const req$ = id
      ? this.admin.updateCategory(id, this.form)
      : this.admin.createCategory(this.form);
    req$.subscribe({
      next: () => {
        this.modalOpen.set(false);
        this.toast.success(id ? 'Đã cập nhật danh mục.' : 'Đã tạo danh mục mới.');
        this.load(this.page());
      },
      error: (err: HttpErrorResponse) => {
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Lưu danh mục thất bại.');
      },
    });
  }

  async toggleVisibility(cat: AdminCategoryDto): Promise<void> {
    if (cat.status === 'VISIBLE') {
      const ok = await this.confirm.confirm({
        title: 'Xác Nhận Ẩn Danh Mục',
        message: `Ẩn "${cat.name}" sẽ tự động ẩn toàn bộ ${cat.productCount} sản phẩm thuộc danh mục này. Tiếp tục?`,
        confirmText: 'Ẩn danh mục',
        variant: 'danger',
      });
      if (!ok) return;
      this.admin.hideCategory(cat.id).subscribe({
        next: () => {
          this.toast.success('Đã ẩn danh mục và các sản phẩm liên quan.');
          this.load(this.page());
        },
        error: () => this.toast.error('Không thể ẩn danh mục.'),
      });
    } else {
      this.admin.showCategory(cat.id).subscribe({
        next: () => {
          this.toast.success('Đã hiện lại danh mục (sản phẩm cũ cần bật lại thủ công).');
          this.load(this.page());
        },
        error: () => this.toast.error('Không thể hiện danh mục.'),
      });
    }
  }

  async remove(cat: AdminCategoryDto): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Xóa danh mục',
      message: `Xóa vĩnh viễn danh mục "${cat.name}"?`,
      confirmText: 'Xóa',
      variant: 'danger',
    });
    if (!ok) return;
    this.admin.deleteCategory(cat.id).subscribe({
      next: () => {
        this.toast.success('Đã xóa danh mục.');
        this.load(this.page());
      },
      error: (err: HttpErrorResponse) =>
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể xóa.'),
    });
  }
}
