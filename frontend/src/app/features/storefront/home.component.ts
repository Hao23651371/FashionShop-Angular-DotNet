import { Component, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { finalize, timeout } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { ProductCardDto } from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';
import { PaginationComponent } from '../../shared/components/pagination.component';
import { ProductCardComponent } from '../../shared/components/product-card.component';
import { StorefrontService } from './storefront.service';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, ProductCardComponent, PaginationComponent],
  template: `
    <!-- Hero Lookbook -->
    <section class="position-relative text-white overflow-hidden" style="background: #141210; min-height: 460px">
      <img
        src="https://res.cloudinary.com/dxk6xlsre/image/upload/v1794394370/trangchu_lz9pjb.png"
        alt="FashionShop Lookbook"
        class="position-absolute top-0 start-0 w-100 h-100 object-fit-cover opacity-50"
      />
      <div class="container position-relative py-5 d-flex align-items-center" style="min-height: 460px">
        <div style="max-width: 560px">
          <span class="badge bg-white text-dark rounded-pill px-3 py-2 mb-3 text-uppercase" style="letter-spacing: 0.1em">
            Bộ sưu tập Studio &amp; Atelier 2026
          </span>
          <h1 class="display-5 fw-bold brand-font mb-3">
            Vẻ đẹp đương đại trong từng đường cắt may
          </h1>
          <p class="lead text-white-50 fs-6 mb-4">
            Khám phá những thiết kế mới nhất với chất liệu tinh tuyển, phom dáng chuẩn mực cho phong cách thường ngày và sự kiện.
          </p>
          <div class="d-flex gap-3 flex-wrap">
            <a routerLink="/shop" class="btn btn-light px-4 py-2 fw-semibold">Khám phá cửa hàng</a>
            <a routerLink="/sale" class="btn btn-outline-light px-4 py-2">Ưu đãi Sale HOT</a>
          </div>
        </div>
      </div>
    </section>

    <!-- Latest Products (10 items / page) -->
    <section class="container py-5">
      <div class="d-flex justify-content-between align-items-end mb-4 flex-wrap gap-2">
        <div>
          <small class="text-uppercase text-muted" style="letter-spacing: 0.1em">Hàng mới về</small>
          <h2 class="h3 fw-bold brand-font mb-0">Sản phẩm mới nhất</h2>
        </div>
        <a routerLink="/shop" class="btn btn-outline-dark btn-sm rounded-pill px-3">
          Xem tất cả <i class="bi bi-arrow-right ms-1"></i>
        </a>
      </div>

      @if (loading()) {
        <div class="text-center py-5 text-muted">
          <div class="spinner-border spinner-border-sm me-2"></div>Đang tải sản phẩm...
        </div>
      } @else if (loadFailed()) {
        <div class="custom-card p-5 text-center text-muted" role="alert">
          <p>Chưa tải được sản phẩm. Bạn thử lại nhé.</p>
          <button type="button" class="btn btn-outline-dark rounded-pill" (click)="loadPage(page())">
            Thử lại
          </button>
        </div>
      } @else if (products().length === 0) {
        <div class="custom-card p-5 text-center text-muted">
          Chưa có sản phẩm nào để hiển thị.
        </div>
      } @else {
        <div class="row row-cols-2 row-cols-md-3 row-cols-lg-5 g-3 g-md-4 mb-4">
          @for (item of products(); track item.id) {
            <div class="col">
              <app-product-card [product]="item" (wishlistToggle)="toggleWishlist($event)" />
            </div>
          }
        </div>

        <app-pagination
          [page]="page()"
          [totalPages]="totalPages()"
          (pageChange)="loadPage($event)"
        />
      }
    </section>
  `,
})
export class HomeComponent implements OnInit {
  private readonly storefront = inject(StorefrontService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly products = signal<ProductCardDto[]>([]);
  readonly page = signal(1);
  readonly totalPages = signal(1);

  ngOnInit(): void {
    this.loadPage(1);
  }

  loadPage(page: number): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.page.set(page);
    this.storefront
      .getLatestProducts(page, 10)
      .pipe(
        timeout(5000),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (res) => {
          this.products.set(res.items);
          this.page.set(res.page);
          this.totalPages.set(res.totalPages);
        },
        error: () => this.loadFailed.set(true),
      });
  }

  toggleWishlist(productId: number): void {
    if (!this.auth.isAuthenticated()) {
      this.toast.info('Vui lòng đăng nhập để lưu sản phẩm yêu thích.');
      void this.router.navigate(['/login'], { queryParams: { returnUrl: '/' } });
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
