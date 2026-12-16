import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { catchError, of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { ProductCardComponent } from '../../shared/components/product-card.component';
import { SalePageResponse, StorefrontService } from './storefront.service';

@Component({
  selector: 'app-sale',
  standalone: true,
  imports: [FormsModule, DecimalPipe, ProductCardComponent],
  template: `
    <section class="bg-dark text-white py-5">
      <div class="container text-center">
        <span class="badge bg-danger rounded-pill px-3 py-2 mb-2">SALE HOT ATELIER</span>
        <h1 class="display-6 fw-bold brand-font mb-2">
          Ưu đãi lên đến {{ saleData()?.maxDiscount ?? 0 }}%
        </h1>
        <p class="text-white-50 small mb-0">
          Săn thiết kế giảm giá tốt nhất cùng mã ưu đãi áp dụng trực tiếp tại bước thanh toán.
        </p>
      </div>
    </section>

    <div class="container py-5">
      <!-- Active Coupons Strip -->
      @if ((saleData()?.coupons?.length ?? 0) > 0) {
        <div class="mb-5">
          <h2 class="h5 fw-bold mb-3">Mã giảm giá đang áp dụng</h2>
          <div class="row g-3">
            @for (c of saleData()!.coupons; track c.id) {
              <div class="col-md-4">
                <div class="custom-card p-3 h-100 d-flex flex-column justify-content-between border-dashed">
                  <div>
                    <div class="d-flex justify-content-between align-items-center mb-1">
                      <span class="badge bg-dark font-monospace fs-6">{{ c.code }}</span>
                      <button type="button" class="btn btn-outline-dark btn-sm" (click)="copyCode(c.code)">
                        <i class="bi bi-clipboard me-1"></i>Sao chép
                      </button>
                    </div>
                    <div class="fw-semibold small mt-2">{{ c.name }}</div>
                    @if (c.minOrderValue) {
                      <small class="text-muted">Đơn tối thiểu {{ c.minOrderValue | number: '1.0-0' }}đ</small>
                    }
                  </div>
                </div>
              </div>
            }
          </div>
        </div>
      }

      <!-- Filters -->
      <div class="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
        <div class="small text-muted">Tìm thấy {{ saleData()?.totalCount ?? 0 }} sản phẩm đang giảm giá</div>
        <div class="d-flex gap-2">
          <select class="form-select form-select-sm" style="width: auto" [(ngModel)]="gender" (ngModelChange)="load()">
            <option value="ALL">Mọi giới tính</option>
            <option value="MALE">Nam</option>
            <option value="FEMALE">Nữ</option>
            <option value="UNISEX">Unisex</option>
          </select>
          <select class="form-select form-select-sm" style="width: auto" [(ngModel)]="sort" (ngModelChange)="load()">
            <option value="discount-desc">Giảm nhiều nhất</option>
            <option value="price-asc">Giá tăng dần</option>
            <option value="price-desc">Giá giảm dần</option>
          </select>
        </div>
      </div>

      @if (loading()) {
        <div class="text-center py-5 text-muted">
          <div class="spinner-border spinner-border-sm me-2"></div>Đang tải sản phẩm sale...
        </div>
      } @else if ((saleData()?.products?.length ?? 0) === 0) {
        <div class="custom-card p-5 text-center text-muted">Hiện chưa có sản phẩm giảm giá.</div>
      } @else {
        <div class="row row-cols-2 row-cols-md-3 row-cols-lg-4 g-3 g-md-4">
          @for (item of saleData()!.products; track item.id) {
            <div class="col">
              <app-product-card [product]="item" (wishlistToggle)="toggleWishlist($event)" />
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class SaleComponent implements OnInit {
  private readonly storefront = inject(StorefrontService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  gender = 'ALL';
  sort = 'discount-desc';
  readonly loading = signal(true);
  readonly saleData = signal<SalePageResponse | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.storefront
      .getSalePage(this.gender, this.sort)
      .pipe(catchError(() => of<SalePageResponse>({ products: [], totalCount: 0, maxDiscount: 0, coupons: [] })))
      .subscribe((res) => {
        this.saleData.set(res);
        this.loading.set(false);
      });
  }

  copyCode(code: string): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(code);
    }
    this.toast.success(`Đã sao chép mã ${code}!`);
  }

  toggleWishlist(productId: number): void {
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: '/sale' } });
      return;
    }
    this.storefront.toggleWishlist(productId).subscribe({
      next: (res) => {
        this.auth.updateCounts({ wishlistCount: res.count });
        this.toast.success(res.liked ? 'Đã thêm vào yêu thích.' : 'Đã bỏ khỏi yêu thích.');
      },
      error: () => this.toast.error('Không thể cập nhật yêu thích.'),
    });
  }
}
