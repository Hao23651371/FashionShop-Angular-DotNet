import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiErrorResponse } from '../../core/models/api.models';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { PaginationComponent } from '../../shared/components/pagination.component';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-products',
  standalone: true,
  imports: [FormsModule, RouterLink, DecimalPipe, PaginationComponent],
  template: `
    <div class="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
      <div>
        <h1 class="h4 fw-bold mb-1">Quản lý Sản phẩm &amp; Biến thể</h1>
        <small class="text-muted">Quản lý danh mục, giá bán, tồn kho và bật/tắt kinh doanh</small>
      </div>
      <a routerLink="/admin/products/new" class="btn btn-dark btn-sm">
        <i class="bi bi-plus-lg me-1"></i>Thêm sản phẩm mới
      </a>
    </div>

    <div class="custom-card p-3 mb-4">
      <div class="row g-2">
        <div class="col-md-4">
          <input type="search" class="form-control form-control-sm" [(ngModel)]="keyword" (keyup.enter)="load(1)" placeholder="Tìm tên sản phẩm..." />
        </div>
        <div class="col-6 col-md-2">
          <select class="form-select form-select-sm" [(ngModel)]="status" (ngModelChange)="load(1)">
            <option value="">Mọi trạng thái</option>
            <option value="ACTIVE">Đang bán</option>
            <option value="INACTIVE">Ngừng bán</option>
          </select>
        </div>
        <div class="col-6 col-md-2">
          <select class="form-select form-select-sm" [(ngModel)]="stock" (ngModelChange)="load(1)">
            <option value="">Mọi tồn kho</option>
            <option value="OUT">Hết hàng (0)</option>
            <option value="LOW">Sắp hết (1–4)</option>
            <option value="AVAILABLE">Còn hàng (≥5)</option>
          </select>
        </div>
        <div class="col-md-2">
          <button type="button" class="btn btn-dark btn-sm w-100" (click)="load(1)">Lọc</button>
        </div>
      </div>
    </div>

    <div class="custom-card overflow-hidden">
      <div class="table-responsive">
        <table class="table table-hover align-middle small mb-0">
          <thead class="table-light">
            <tr>
              <th>Sản phẩm</th>
              <th>Danh mục</th>
              <th class="text-end">Giá bán</th>
              <th class="text-center">Biến thể / Tồn</th>
              <th class="text-center">Trạng thái</th>
              <th class="text-end">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            @if (loading()) {
              <tr><td colspan="6" class="text-center py-4 text-muted">Đang tải...</td></tr>
            } @else if (items().length === 0) {
              <tr><td colspan="6" class="text-center py-4 text-muted">Không có sản phẩm nào.</td></tr>
            } @else {
              @for (p of items(); track p.id) {
                <tr>
                  <td>
                    <div class="d-flex align-items-center gap-2">
                      <img [src]="p.imageUrl || '/images/logo.png'" [alt]="p.name" class="rounded object-fit-cover bg-light" style="width: 44px; height: 54px" />
                      <div>
                        <div class="fw-semibold">{{ p.name }}</div>
                        <small class="text-muted">#{{ p.id }} • {{ p.gender }}</small>
                      </div>
                    </div>
                  </td>
                  <td>{{ p.categoryName }}</td>
                  <td class="text-end">
                    @if (p.onSale && p.salePrice) {
                      <div class="fw-bold text-danger">{{ p.salePrice | number: '1.0-0' }}đ</div>
                      <small class="text-muted text-decoration-line-through">{{ p.price | number: '1.0-0' }}đ</small>
                    } @else {
                      <div class="fw-bold">{{ p.price | number: '1.0-0' }}đ</div>
                    }
                  </td>
                  <td class="text-center">
                    <span class="badge bg-light text-dark border me-1">{{ p.variantCount }} SKU</span>
                    <span class="badge" [class.bg-danger]="p.totalStock === 0" [class.bg-warning]="p.totalStock > 0 && p.totalStock < 5" [class.text-dark]="p.totalStock > 0 && p.totalStock < 5" [class.bg-success]="p.totalStock >= 5">
                      Tồn: {{ p.totalStock }}
                    </span>
                  </td>
                  <td class="text-center">
                    <span class="badge rounded-pill" [class.bg-success-subtle]="p.status === 'ACTIVE'" [class.text-success]="p.status === 'ACTIVE'" [class.bg-secondary-subtle]="p.status !== 'ACTIVE'" [class.text-secondary]="p.status !== 'ACTIVE'">
                      {{ p.status === 'ACTIVE' ? 'Đang bán' : 'Đang ẩn' }}
                    </span>
                  </td>
                  <td class="text-end">
                    <div class="btn-group btn-group-sm">
                      <a [routerLink]="['/admin/products/edit', p.id]" class="btn btn-outline-secondary">Sửa</a>
                      <button type="button" class="btn btn-outline-primary" (click)="toggleStatus(p)">
                        {{ p.status === 'ACTIVE' ? 'Tắt' : 'Bật' }}
                      </button>
                      <button type="button" class="btn btn-outline-danger" (click)="remove(p)">Xóa</button>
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
  `,
})
export class AdminProductsComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);

  readonly loading = signal(true);
  readonly items = signal<any[]>([]);
  readonly page = signal(1);
  readonly totalPages = signal(1);

  keyword = '';
  status = '';
  stock = '';

  ngOnInit(): void {
    this.load(1);
  }

  load(p: number): void {
    this.loading.set(true);
    this.admin.getProducts({ page: p, pageSize: 10, keyword: this.keyword, status: this.status, stock: this.stock }).subscribe({
      next: (res) => {
        this.items.set(res.paged.items);
        this.page.set(res.paged.page);
        this.totalPages.set(res.paged.totalPages);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.toast.error('Không thể tải danh sách sản phẩm.');
      },
    });
  }

  toggleStatus(p: any): void {
    this.admin.toggleProductStatus(p.id).subscribe({
      next: () => {
        this.toast.success('Đã đổi trạng thái sản phẩm.');
        this.load(this.page());
      },
      error: (err: HttpErrorResponse) => this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể đổi trạng thái.'),
    });
  }

  async remove(p: any): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Xóa sản phẩm',
      message: `Xóa sản phẩm "${p.name}"? (Nếu sản phẩm đã có trong đơn hàng, hệ thống sẽ chặn xóa).`,
      confirmText: 'Xóa',
      variant: 'danger',
    });
    if (!ok) return;
    this.admin.deleteProduct(p.id).subscribe({
      next: () => {
        this.toast.success('Đã xóa sản phẩm.');
        this.load(this.page());
      },
      error: (err: HttpErrorResponse) => this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể xóa sản phẩm.'),
    });
  }
}
