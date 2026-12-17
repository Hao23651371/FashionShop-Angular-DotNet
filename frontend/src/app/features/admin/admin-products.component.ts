import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminCategoryDto, ApiErrorResponse } from '../../core/models/api.models';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { PaginationComponent } from '../../shared/components/pagination.component';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-products',
  standalone: true,
  imports: [FormsModule, RouterLink, DecimalPipe, PaginationComponent],
  templateUrl: './admin-products.component.html',
  styleUrl: './admin-products.component.css',
})
export class AdminProductsComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);

  readonly loading = signal(true);
  readonly items = signal<any[]>([]);
  readonly categories = signal<AdminCategoryDto[]>([]);
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly totalItems = signal(0);

  readonly stats = signal({
    totalProducts: 0,
    visibleCategories: 0,
    lowStockCount: 0,
    inventoryValue: 0,
    activeProducts: 0,
    outOfStockCount: 0,
  });
  keyword = '';
  categoryId: number | null = null;
  status = '';
  stock = '';

  ngOnInit(): void {
    this.admin.getProductFormMeta('edit').subscribe({
      next: (m) => this.categories.set(m.categories),
      error: () => this.toast.error('Không tải được danh mục.'),
    });
    this.load(1);
  }

  formatCode(id: number): string {
    return String(id).padStart(3, '0');
  }

  load(p: number): void {
    this.loading.set(true);
    this.admin
      .getProducts({
        page: p,
        pageSize: 10,
        keyword: this.keyword,
        categoryId: this.categoryId,
        status: this.status,
        stock: this.stock,
      })
      .subscribe({
        next: (res) => {
          this.items.set(res.paged?.items || []);
          this.page.set(res.paged?.page ?? 1);
          this.totalPages.set(res.paged?.totalPages ?? 1);
          this.totalItems.set(res.paged?.totalItems ?? 0);
          this.stats.set(res);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.toast.error('Không thể tải danh sách sản phẩm.');
        },
      });
  }

  async toggleStatus(p: any): Promise<void> {
    if (p.status === 'ACTIVE') {
      const ok = await this.confirm.confirm({
        title: 'Xác Nhận Ẩn Sản Phẩm',
        message: `Bạn có chắc muốn ẩn sản phẩm "${p.name}"? Trạng thái sẽ chuyển sang Tạm dừng.`,
        confirmText: 'Ẩn sản phẩm',
        variant: 'danger',
      });
      if (!ok) return;
    }
    this.admin.toggleProductStatus(p.id).subscribe({
      next: () => {
        this.toast.success('Đã cập nhật trạng thái sản phẩm.');
        this.load(this.page());
      },
      error: (err: HttpErrorResponse) =>
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể đổi trạng thái.'),
    });
  }

  async remove(p: any): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Xác Nhận Xóa Sản Phẩm',
      message: `Xóa vĩnh viễn sản phẩm "${p.name}" khỏi cơ sở dữ liệu? Toàn bộ biến thể và hình ảnh liên kết sẽ bị xóa (chặn xóa nếu đã có đơn hàng).`,
      confirmText: 'Xóa sản phẩm',
      variant: 'danger',
    });
    if (!ok) return;
    this.admin.deleteProduct(p.id).subscribe({
      next: () => {
        this.toast.success('Đã xóa sản phẩm.');
        this.load(this.page());
      },
      error: (err: HttpErrorResponse) =>
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể xóa sản phẩm.'),
    });
  }
}
