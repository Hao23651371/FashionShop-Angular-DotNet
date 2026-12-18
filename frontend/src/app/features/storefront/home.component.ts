import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { PagedResponse, ProductCardDto } from '../../core/models/api.models';
import { PaginationComponent } from '../../shared/components/pagination.component';
import { ProductCardComponent } from '../../shared/components/product-card.component';
import { StorefrontService } from './storefront.service';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, ProductCardComponent, PaginationComponent],
  template: `
    <div class="home-page">
      <!-- Hero Banner giống 1:1 user/home.html (ảnh gốc, không chữ, không lớp phủ tối, 2 nút giữa đáy) -->
      <section class="home-hero">
        <div class="home-hero-banner">
          <img
            src="https://res.cloudinary.com/dxk6xlsre/image/upload/v1794394370/trangchu_lz9pjb.png"
            alt="Studio & Atelier - Thời trang tối giản, chất liệu chọn lọc"
            class="home-hero-img"
          />
          <div class="home-hero-actions">
            <a routerLink="/shop" class="btn home-btn-primary">Khám phá cửa hàng</a>
            <a routerLink="/sale" class="btn home-btn-ghost">Xem khuyến mãi</a>
          </div>
        </div>
      </section>

      <!-- Sản phẩm mới (10 món/trang, lưới 5 cột giống Java gốc) -->
      <div class="home-section-head">
        <h2 class="home-section-title">Sản phẩm mới</h2>
        <a routerLink="/shop" class="home-section-link">
          Xem tất cả sản phẩm <i class="bi bi-arrow-right"></i>
        </a>
      </div>

      @if (loading()) {
        <div class="home-empty">
          <div class="spinner-border spinner-border-sm me-2"></div>Đang tải sản phẩm...
        </div>
      } @else if (products().length === 0) {
        <div class="home-empty">Chưa có sản phẩm nào để hiển thị.</div>
      } @else {
        <div class="product-grid">
          @for (p of products(); track p.id) {
            <app-product-card [product]="p" />
          }
        </div>

        <app-pagination
          [page]="page()"
          [totalPages]="totalPages()"
          (pageChange)="loadPage($event)"
        />
      }

      <!-- Band CTA cuối trang giống 1:1 user/home.html -->
      <section class="home-band">
        <div>
          <h3>Miễn phí vận chuyển đơn từ 1.000.000 ₫</h3>
          <p>Đổi trả trong 7 ngày · Hỗ trợ tư vấn stylist qua chatbot AI</p>
        </div>
        <a routerLink="/shop" class="btn home-btn-primary">Mua ngay</a>
      </section>
    </div>
  `,
})
export class HomeComponent implements OnInit {
  private readonly storefront = inject(StorefrontService);

  readonly loading = signal(true);
  readonly products = signal<ProductCardDto[]>([]);
  readonly page = signal(1);
  readonly totalPages = signal(1);

  ngOnInit(): void {
    this.loadPage(1);
  }

  loadPage(page: number): void {
    this.loading.set(true);
    this.storefront
      .getLatestProducts(page, 10)
      .pipe(
        catchError(() =>
          of<PagedResponse<ProductCardDto>>({
            items: [],
            page: 1,
            pageSize: 10,
            totalItems: 0,
            totalPages: 1,
          }),
        ),
      )
      .subscribe((res) => {
        this.products.set(res.items);
        this.page.set(res.page);
        this.totalPages.set(res.totalPages);
        this.loading.set(false);
      });
  }
}
