import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { PagedResponse, ProductCardDto, PublicCategoryDto } from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';
import { PaginationComponent } from '../../shared/components/pagination.component';
import { ProductCardComponent } from '../../shared/components/product-card.component';
import { StorefrontService } from './storefront.service';

const PRICE_OPTIONS = [
  { value: '', label: 'Tất cả mức giá' },
  { value: 'under500', label: 'Dưới 500.000 ₫' },
  { value: '500to1m', label: '500.000 ₫ – 1.000.000 ₫' },
  { value: '1mto2m', label: '1.000.000 ₫ – 2.000.000 ₫' },
  { value: 'above2m', label: 'Trên 2.000.000 ₫' },
] as const;

const GENDER_OPTIONS = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'FEMALE', label: 'Nữ' },
  { value: 'MALE', label: 'Nam' },
  { value: 'UNISEX', label: 'Unisex' },
] as const;

@Component({
  selector: 'app-shop',
  standalone: true,
  imports: [FormsModule, RouterLink, ProductCardComponent, PaginationComponent],
  template: `
    <div class="container py-4 py-md-5 shop-page">
      <!-- Breadcrumb -->
      <nav aria-label="breadcrumb" class="shop-breadcrumb">
        <a routerLink="/">Trang chủ</a>
        <span class="mx-2">/</span>
        @if (activeCategoryName()) {
          <a routerLink="/shop">Sản phẩm</a>
          <span class="mx-2">/</span>
          <span class="text-dark fw-semibold">{{ activeCategoryName() }}</span>
        } @else {
          <span class="text-dark fw-semibold">Sản phẩm</span>
        }
      </nav>

      <!-- Header -->
      <div class="shop-header d-flex justify-content-between align-items-end flex-wrap gap-2">
        <div>
          <h1 class="shop-title">
            @if (keyword) {
              Kết quả tìm kiếm: "{{ keyword }}"
            } @else if (activeCategoryName()) {
              {{ activeCategoryName() }}
            } @else {
              Bộ Sưu Tập Thời Trang
            }
          </h1>
        </div>
        <div class="shop-count">Hiển thị {{ totalItems() }} sản phẩm</div>
      </div>

      <div class="row g-4">
        <!-- LEFT SIDEBAR FILTER (Legacy Java layout) -->
        <aside class="col-lg-3 col-md-4">
          <div class="shop-sidebar">
            <!-- Categories -->
            <div class="filter-group">
              <div class="filter-group-title">Danh mục</div>
              <div class="d-flex flex-column gap-1">
                <button
                  type="button"
                  class="filter-cat-item"
                  [class.active]="categoryId === null"
                  (click)="selectCategory(null)"
                >
                  <span>Tất cả sản phẩm</span>
                </button>
                @for (c of categories(); track c.id) {
                  <button
                    type="button"
                    class="filter-cat-item"
                    [class.active]="categoryId === c.id"
                    (click)="selectCategory(c.id)"
                  >
                    <span>{{ c.name }}</span>
                  </button>
                }
              </div>
            </div>

            <!-- Gender -->
            <div class="filter-group">
              <div class="filter-group-title">Giới tính</div>
              <div class="gender-pills">
                @for (g of genderOptions; track g.value) {
                  <button
                    type="button"
                    class="gender-pill"
                    [class.active]="gender === g.value"
                    (click)="selectGender(g.value)"
                  >
                    {{ g.label }}
                  </button>
                }
              </div>
            </div>

            <!-- Price Range -->
            <div class="filter-group">
              <div class="filter-group-title">Mức giá</div>
              <div class="d-flex flex-column gap-1">
                @for (p of priceOptions; track p.value) {
                  <button
                    type="button"
                    class="price-option"
                    [class.active]="priceRange === p.value"
                    (click)="selectPrice(p.value)"
                  >
                    <span>{{ p.label }}</span>
                  </button>
                }
              </div>
            </div>

            <!-- Sale filter -->
            <div class="filter-group">
              <div class="filter-group-title">Ưu đãi</div>
              <div class="form-check">
                <input
                  id="onSaleOnly"
                  type="checkbox"
                  class="form-check-input"
                  [(ngModel)]="onSaleOnly"
                  (ngModelChange)="applyFilters(1)"
                />
                <label for="onSaleOnly" class="form-check-label small text-dark" style="cursor: pointer">
                  Chỉ xem sản phẩm đang giảm giá
                </label>
              </div>
            </div>

            <!-- Reset Filters -->
            @if (hasActiveFilters()) {
              <button type="button" class="btn-reset-filter" (click)="resetFilters()">
                <i class="bi bi-arrow-counterclockwise"></i>
                <span>Xóa bộ lọc</span>
              </button>
            }
          </div>
        </aside>

        <!-- RIGHT CONTENT: TOOLBAR + PRODUCT GRID + PAGINATION -->
        <section class="col-lg-9 col-md-8">
          <div class="shop-toolbar">
            <div class="active-filters">
              @if (keyword) {
                <button type="button" class="filter-chip" (click)="clearKeyword()">
                  <span>Từ khóa: "{{ keyword }}"</span>
                  <i class="bi bi-x remove"></i>
                </button>
              }
              @if (activeCategoryName()) {
                <button type="button" class="filter-chip" (click)="selectCategory(null)">
                  <span>{{ activeCategoryName() }}</span>
                  <i class="bi bi-x remove"></i>
                </button>
              }
              @if (gender !== 'ALL') {
                <button type="button" class="filter-chip" (click)="selectGender('ALL')">
                  <span>Giới tính: {{ genderLabel(gender) }}</span>
                  <i class="bi bi-x remove"></i>
                </button>
              }
              @if (priceRange) {
                <button type="button" class="filter-chip" (click)="selectPrice('')">
                  <span>{{ priceLabel(priceRange) }}</span>
                  <i class="bi bi-x remove"></i>
                </button>
              }
              @if (onSaleOnly) {
                <button type="button" class="filter-chip" (click)="toggleSaleOnly(false)">
                  <span>Đang giảm giá</span>
                  <i class="bi bi-x remove"></i>
                </button>
              }
              @if (!hasActiveFilters()) {
                <span class="small text-muted align-self-center">Tất cả sản phẩm đang kinh doanh</span>
              }
            </div>

            <div class="d-flex align-items-center gap-2">
              <label for="shopSortSelect" class="small text-muted mb-0 text-nowrap">Sắp xếp:</label>
              <select
                id="shopSortSelect"
                class="sort-select"
                [(ngModel)]="sort"
                (ngModelChange)="applyFilters(1)"
              >
                <option value="newest">Mới nhất</option>
                <option value="price-asc">Giá: Thấp đến Cao</option>
                <option value="price-desc">Giá: Cao đến Thấp</option>
                <option value="name-asc">Tên: A – Z</option>
                <option value="discount-desc">Giảm giá nhiều nhất</option>
              </select>
            </div>
          </div>

          @if (loading()) {
            <div class="text-center py-5 text-muted">
              <div class="spinner-border spinner-border-sm me-2"></div>Đang tải sản phẩm...
            </div>
          } @else if (products().length === 0) {
            <div class="empty-shop">
              <i class="bi bi-bag-x empty-shop-icon"></i>
              <h3>Không tìm thấy sản phẩm phù hợp</h3>
              <p>Rất tiếc, không có thiết kế nào khớp với điều kiện lọc hiện tại của bạn.</p>
              <button type="button" class="btn btn-dark rounded-0 px-4 py-2 text-uppercase fs-8 letter-spacing-1" (click)="resetFilters()">
                Xem tất cả sản phẩm
              </button>
            </div>
          } @else {
            <div class="products-grid">
              @for (item of products(); track item.id) {
                <app-product-card [product]="item" (wishlistToggle)="toggleWishlist($event)" />
              }
            </div>

            <div class="shop-pagination">
              <app-pagination [page]="page()" [totalPages]="totalPages()" (pageChange)="applyFilters($event)" />
            </div>
          }
        </section>
      </div>
    </div>
  `,
})
export class ShopComponent implements OnInit {
  private readonly storefront = inject(StorefrontService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly genderOptions = GENDER_OPTIONS;
  readonly priceOptions = PRICE_OPTIONS;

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

  readonly activeCategoryName = computed(() => {
    const id = this.categoryId;
    if (!id) return null;
    return this.categories().find((c) => c.id === id)?.name ?? null;
  });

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

  hasActiveFilters(): boolean {
    return Boolean(
      this.keyword.trim() ||
        this.categoryId !== null ||
        this.gender !== 'ALL' ||
        this.priceRange ||
        this.onSaleOnly,
    );
  }

  selectCategory(id: number | null): void {
    this.categoryId = id;
    this.applyFilters(1);
  }

  selectGender(g: string): void {
    this.gender = g;
    this.applyFilters(1);
  }

  selectPrice(range: string): void {
    this.priceRange = range;
    this.applyFilters(1);
  }

  toggleSaleOnly(val: boolean): void {
    this.onSaleOnly = val;
    this.applyFilters(1);
  }

  clearKeyword(): void {
    this.keyword = '';
    this.applyFilters(1);
  }

  genderLabel(g: string): string {
    return GENDER_OPTIONS.find((x) => x.value === g)?.label ?? g;
  }

  priceLabel(range: string): string {
    return PRICE_OPTIONS.find((x) => x.value === range)?.label ?? range;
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
