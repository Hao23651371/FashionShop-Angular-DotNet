import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminCategoryDto, ApiErrorResponse } from '../../core/models/api.models';
import { CategoryStatus } from '../../core/models/enums';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { PaginationComponent } from '../../shared/components/pagination.component';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-categories',
  standalone: true,
  imports: [FormsModule, PaginationComponent],
  template: `
    <div class="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
      <div>
        <h1 class="h4 fw-bold mb-1">Quản lý Danh mục</h1>
        <small class="text-muted">Ẩn danh mục sẽ tự động ẩn toàn bộ sản phẩm bên trong</small>
      </div>
      <button type="button" class="btn btn-dark btn-sm" (click)="openModal()">
        <i class="bi bi-plus-lg me-1"></i>Thêm danh mục
      </button>
    </div>

    <!-- KPIs -->
    <div class="row g-3 mb-4">
      <div class="col-6 col-md-3"><div class="custom-card p-3"><small class="text-muted">Tổng danh mục</small><div class="h4 fw-bold mb-0">{{ stats().total }}</div></div></div>
      <div class="col-6 col-md-3"><div class="custom-card p-3"><small class="text-muted">Đang hiển thị</small><div class="h4 fw-bold text-success mb-0">{{ stats().visible }}</div></div></div>
      <div class="col-6 col-md-3"><div class="custom-card p-3"><small class="text-muted">Đang ẩn</small><div class="h4 fw-bold text-secondary mb-0">{{ stats().hidden }}</div></div></div>
      <div class="col-6 col-md-3"><div class="custom-card p-3"><small class="text-muted">Sản phẩm thuộc nhóm</small><div class="h4 fw-bold text-primary mb-0">{{ stats().products }}</div></div></div>
    </div>

    <!-- Filter -->
    <div class="custom-card p-3 mb-4">
      <div class="row g-2">
        <div class="col-md-5">
          <input type="search" class="form-control form-control-sm" [(ngModel)]="keyword" (keyup.enter)="load(1)" placeholder="Tìm theo tên danh mục..." />
        </div>
        <div class="col-md-3">
          <select class="form-select form-select-sm" [(ngModel)]="statusFilter" (ngModelChange)="load(1)">
            <option value="">Tất cả trạng thái</option>
            <option value="VISIBLE">Đang hiển thị</option>
            <option value="HIDDEN">Đang ẩn</option>
          </select>
        </div>
        <div class="col-md-2">
          <button type="button" class="btn btn-dark btn-sm w-100" (click)="load(1)">Lọc</button>
        </div>
      </div>
    </div>

    <!-- Table -->
    <div class="custom-card overflow-hidden">
      <div class="table-responsive">
        <table class="table table-hover align-middle small mb-0">
          <thead class="table-light">
            <tr>
              <th>ID</th>
              <th>Tên danh mục</th>
              <th class="text-center">Số sản phẩm</th>
              <th class="text-center">Trạng thái</th>
              <th class="text-end">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            @if (loading()) {
              <tr><td colspan="5" class="text-center py-4 text-muted">Đang tải...</td></tr>
            } @else if (items().length === 0) {
              <tr><td colspan="5" class="text-center py-4 text-muted">Chưa có danh mục nào.</td></tr>
            } @else {
              @for (cat of items(); track cat.id) {
                <tr>
                  <td class="font-monospace">#{{ cat.id }}</td>
                  <td class="fw-semibold">{{ cat.name }}</td>
                  <td class="text-center">{{ cat.productCount }}</td>
                  <td class="text-center">
                    <span class="badge rounded-pill" [class.bg-success-subtle]="cat.status === 'VISIBLE'" [class.text-success]="cat.status === 'VISIBLE'" [class.bg-secondary-subtle]="cat.status === 'HIDDEN'" [class.text-secondary]="cat.status === 'HIDDEN'">
                      {{ cat.status === 'VISIBLE' ? 'Hiển thị' : 'Đang ẩn' }}
                    </span>
                  </td>
                  <td class="text-end">
                    <div class="btn-group btn-group-sm">
                      <button type="button" class="btn btn-outline-secondary" (click)="openModal(cat)">Sửa</button>
                      @if (cat.status === 'VISIBLE') {
                        <button type="button" class="btn btn-outline-warning" (click)="toggleVisibility(cat)">Ẩn</button>
                      } @else {
                        <button type="button" class="btn btn-outline-success" (click)="toggleVisibility(cat)">Hiện</button>
                      }
                      <button type="button" class="btn btn-outline-danger" [disabled]="cat.productCount > 0" (click)="remove(cat)">Xóa</button>
                    </div>
                  </td>
                </tr>
              }
            }
          </tbody>
        </table>
      </div>
      <div class="p-3 border-top">
        <app-pagination [page]="page()" [totalPages]="totalPages()" (pageChange)="load($event)" />
      </div>
    </div>

    <!-- Modal -->
    @if (modalOpen()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content border-0 shadow-lg rounded-4">
            <div class="modal-header border-0 pb-0">
              <h5 class="modal-title fw-bold">{{ editingId() ? 'Sửa danh mục' : 'Thêm danh mục mới' }}</h5>
              <button type="button" class="btn-close" (click)="modalOpen.set(false)"></button>
            </div>
            <form (ngSubmit)="save()">
              <div class="modal-body">
                <div class="mb-3">
                  <label class="form-label small fw-semibold">Tên danh mục</label>
                  <input type="text" name="name" class="form-control" maxlength="100" [(ngModel)]="form.name" required />
                </div>
                <div>
                  <label class="form-label small fw-semibold">Trạng thái</label>
                  <select name="status" class="form-select" [(ngModel)]="form.status">
                    <option value="VISIBLE">Hiển thị (VISIBLE)</option>
                    <option value="HIDDEN">Ẩn (HIDDEN)</option>
                  </select>
                </div>
              </div>
              <div class="modal-footer border-0 pt-0">
                <button type="button" class="btn btn-outline-secondary btn-sm" (click)="modalOpen.set(false)">Hủy</button>
                <button type="submit" class="btn btn-dark btn-sm">Lưu</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    }
  `,
})
export class AdminCategoriesComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);

  readonly loading = signal(true);
  readonly items = signal<AdminCategoryDto[]>([]);
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly stats = signal({ total: 0, visible: 0, hidden: 0, products: 0 });

  keyword = '';
  statusFilter = '';

  readonly modalOpen = signal(false);
  readonly editingId = signal<number | null>(null);
  form: { name: string; status: CategoryStatus } = { name: '', status: 'VISIBLE' };

  ngOnInit(): void {
    this.load(1);
  }

  load(p: number): void {
    this.loading.set(true);
    this.admin.getCategories({ page: p, pageSize: 10, keyword: this.keyword, status: this.statusFilter }).subscribe({
      next: (res) => {
        this.items.set(res.paged.items);
        this.page.set(res.paged.page);
        this.totalPages.set(res.paged.totalPages);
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
    const req$ = id ? this.admin.updateCategory(id, this.form) : this.admin.createCategory(this.form);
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
        title: 'Ẩn danh mục',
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
      error: (err: HttpErrorResponse) => this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể xóa.'),
    });
  }
}
