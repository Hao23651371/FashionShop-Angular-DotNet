import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { PagedResponse, ProductCardDto, PublicCategoryDto } from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';
import { PaginationComponent } from '../../shared/components/pagination.component';
import { ProductCardComponent } from '../../shared/components/product-card.component';
import { StorefrontService } from './storefront.service';

@Component({
  selector: 'app-shop',
  standalone: true,
  imports: [FormsModule, ProductCardComponent, PaginationComponent],
  template: `
    <div class="container py-4 py-md-5">
      <div class="d-flex justify-content-between align-items-end mb-4 flex-wrap gap-2">
        <div>
          <small class="text-uppercase text-muted" style="letter-spacing: 0.1em">Cửa hàng</small>
          <h1 class="h3 fw-bold brand-font mb-0">Tất cả sản phẩm</h1>
        </div>
        <div class="text-muted small">Hiển thị {{ totalItems() }} sản phẩm</div>
      </div>

      <!-- Filter Bar -->
      <div class="custom-card p-3 mb-4">
        <div class="row g-2 align-items-end">
          <div class="col-md-3">
            <label class="form-label small fw-semibold mb-1">Từ khóa</label>
            <input
              type="search"
              class="form-control form-control-sm"
              [(ngModel)]="keyword"
              (keyup.enter)="applyFilters(1)"
              placeholder="Tên sản phẩm..."
            />
          </div>
          <div class="col-6 col-md-2">
            <label class="form-label small fw-semibold mb-1">Danh mục</label>
            <select class="form-select form-select-sm" [(ngModel)]="categoryId" (ngModelChange)="applyFilters(1)">
              <option [ngValue]="null">Tất cả danh mục</option>
              @for (c of categories(); track c.id) {
                <option [ngValue]="c.id">{{ c.name }}</option>
              }
            </select>
          </div>
          <div class="col-6 col-md-2">
            <label class="form-label small fw-semibold mb-1">Giới tính</label>
            <select class="form-select form-select-sm" [(ngModel)]="gender" (ngModelChange)="applyFilters(1)">
              <option value="ALL">Tất cả</option>
              <option value="MALE">Nam</option>
              <option value="FEMALE">Nữ</option>
              <option value="UNISEX">Unisex</option>
            </select>
          </div>
          <div class="col-6 col-md-2">
            <label class="form-label small fw-semibold mb-1">Khoảng giá</label>
            <select class="form-select form-select-sm" [(ngModel)]="priceRange" (ngModelChange)="applyFilters(1)">
              <option value="">Mọi mức giá</option>
              <option value="under500">Dưới 500.000đ</option>
              <option value="500to1m">500.000đ – 1.000.000đ</option>
              <option value="1mto2m">1.000.000đ – 2.000.000đ</option>
              <option value="above2m">Trên 2.000.000đ</option>
            </select>
          </div>
          <div class="col-6 col-md-2">
            <label class="form-label small fw-semibold mb-1">Sắp xếp</label>
            <select class="form-select form-select-sm" [(ngModel)]="sort" (ngModelChange)="applyFilters(1)">
              <option value="newest">Mới nhất</option>
              <option value="price-asc">Giá tăng dần</option>
              <option value="price-desc">Giá giảm dần</option>
              <option value="name-asc">Tên A–Z</option>
              <option value="discount-desc">Giảm giá nhiều nhất</option>
            </select>
          </div>
          <div class="col-md-1 d-flex align-items-center gap-2">
            <div class="form-check mb-1">
              <input
                id="onSaleOnly"
                type="checkbox"
                class="form-check-input"
                [(ngModel)]="onSaleOnly"
                (ngModelChange)="applyFilters(1)"
              />
              <label for="onSaleOnly" class="form-check-label small">Sale</label>
            </div>
          </div>
        </div>
      </div>

      <!-- Product Grid -->
      @if (loading()) {
        <div class="text-center py-5 text-muted">
          <div class="spinner-border spinner-border-sm me-2"></div>Đang tải sản phẩm...
        </div>
      } @else if (products().length === 0) {
        <div class="custom-card p-5 text-center">
          <i class="bi bi-search display-5 text-muted d-block mb-3"></i>
          <h5 class="fw-bold">Không tìm thấy sản phẩm phù hợp</h5>
          <p class="text-muted small mb-3">Thử thay đổi bộ lọc hoặc xóa từ khóa tìm kiếm.</p>
          <button type="button" class="btn btn-dark-custom btn-sm" (click)="resetFilters()">Xóa bộ lọc</button>
        </div>
      } @else {
        <div class="row row-cols-2 row-cols-md-3 row-cols-lg-4 g-3 g-md-4 mb-4">
          @for (item of products(); track item.id) {
            <div class="col">
              <app-product-card [product]="item" (wishlistToggle)="toggleWishlist($event)" />
            </div>
          }
        </div>

        <app-pagination [page]="page()" [totalPages]="totalPages()" (pageChange)="applyFilters($event)" />
      }
    </div>
  `,
})
export class ShopComponent implements OnInit {
  private readonly storefront = inject(StorefrontService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly categories = signal<PublicCategoryDto[]>([]);
  readonly products = signal<ProductCardDto[]>([]);
  readonly loading = signal(true);
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly totalItems = signal(0);

  keyword = '';
  categoryId: number | null = null;
  gender = 'ALL';
  priceRange = '';
  sort = 'newest';
  onSaleOnly = false;

  ngOnInit(): void {
    this.storefront
      .getCategories()
      .pipe(catchError(() => of<PublicCategoryDto[]>([])))
      .subscribe((cats) => this.categories.set(cats));

    this.route.queryParamMap.subscribe((q) => {
      this.keyword = q.get('keyword') ?? '';
      const cat = q.get('categoryId');
      this.categoryId = cat ? Number(cat) : null;
      this.gender = q.get('gender') ?? 'ALL';
      this.priceRange = q.get('priceRange') ?? '';
      this.sort = q.get('sort') ?? 'newest';
      this.onSaleOnly = q.get('onSaleOnly') === 'true';
      const p = Number(q.get('page') ?? '1') || 1;
      this.fetchProducts(p);
    });
  }

  applyFilters(targetPage: number): void {
    void this.router.navigate(['/shop'], {
      queryParams: {
        keyword: this.keyword.trim() || null,
        categoryId: this.categoryId || null,
        gender: this.gender !== 'ALL' ? this.gender : null,
        priceRange: this.priceRange || null,
        sort: this.sort !== 'newest' ? this.sort : null,
        onSaleOnly: this.onSaleOnly ? 'true' : null,
        page: targetPage > 1 ? targetPage : null,
      },
    });
  }

  resetFilters(): void {
    this.keyword = '';
    this.categoryId = null;
    this.gender = 'ALL';
    this.priceRange = '';
    this.sort = 'newest';
    this.onSaleOnly = false;
    void this.router.navigate(['/shop']);
  }

  private fetchProducts(page: number): void {
    this.loading.set(true);
    this.storefront
      .getShopProducts({
        keyword: this.keyword,
        categoryId: this.categoryId,
        gender: this.gender,
        priceRange: this.priceRange,
        sort: this.sort,
        onSaleOnly: this.onSaleOnly,
        page,
        pageSize: 12,
      })
      .pipe(
        catchError(() =>
          of<PagedResponse<ProductCardDto>>({
            items: [],
            page: 1,
            pageSize: 12,
            totalItems: 0,
            totalPages: 1,
          }),
        ),
      )
      .subscribe((res) => {
        this.products.set(res.items);
        this.page.set(res.page);
        this.totalPages.set(res.totalPages);
        this.totalItems.set(res.totalItems);
        this.loading.set(false);
      });
  }

  toggleWishlist(productId: number): void {
    if (!this.auth.isAuthenticated()) {
      this.toast.info('Vui lòng đăng nhập để lưu sản phẩm yêu thích.');
      void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    this.storefront.toggleWishlist(productId).subscribe({
      next: (res) => {
        this.auth.updateCounts({ wishlistCount: res.count });
        this.toast.success(res.liked ? 'Đã thêm vào danh sách yêu thích.' : 'Đã bỏ khỏi yêu thích.');
      },
      error: () => this.toast.error('Không thể cập nhật danh sách yêu thích.'),
    });
  }
}
