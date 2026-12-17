import { DatePipe, DecimalPipe, isPlatformBrowser } from '@angular/common';
import { Component, ElementRef, OnInit, PLATFORM_ID, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { ProductCardComponent } from '../../shared/components/product-card.component';
import { SaleCouponDto, SalePageResponse, StorefrontService } from './storefront.service';

@Component({
  selector: 'app-sale',
  standalone: true,
  imports: [FormsModule, DecimalPipe, DatePipe, RouterLink, ProductCardComponent],
  template: `
    <div class="container py-4 py-md-5">
      <!-- Breadcrumb -->
      <nav aria-label="breadcrumb" class="mb-3">
        <ol class="breadcrumb fs-7 mb-0">
          <li class="breadcrumb-item"><a routerLink="/" class="text-decoration-none text-muted">Trang chủ</a></li>
          <li class="breadcrumb-item active text-dark" aria-current="page">Ưu Đãi Đặc Quyền (Sale)</li>
        </ol>
      </nav>

      <!-- Atelier Seasonal Sale Hero Banner -->
      <section class="sale-hero-banner">
        <div class="position-relative" style="z-index: 1">
          <div class="sale-tag-top">
            <i class="bi bi-fire"></i>
            <span>Atelier Seasonal Sale</span>
          </div>
          <h1 class="sale-hero-title font-serif">
            Ưu Đãi Độc Quyền — Giảm đến {{ saleData()?.maxDiscount ?? 0 }}%
          </h1>
          <p class="sale-hero-desc">
            Khám phá những thiết kế tinh tuyển được chế tác tỉ mỉ với mức giá hấp dẫn nhất mùa.
            Áp dụng thêm mã giảm giá đặc quyền ngay tại bước thanh toán.
          </p>
          <div class="d-flex flex-wrap gap-2">
            <span class="sale-stat-pill">
              <i class="bi bi-tags text-danger"></i>
              <span><strong>{{ saleData()?.totalCount ?? 0 }}</strong> thiết kế ưu đãi</span>
            </span>
            <span class="sale-stat-pill">
              <i class="bi bi-percent text-danger"></i>
              <span>Giảm tối đa <strong>{{ saleData()?.maxDiscount ?? 0 }}%</strong></span>
            </span>
            <span class="sale-stat-pill">
              <i class="bi bi-ticket-perforated text-danger"></i>
              <span><strong>{{ saleData()?.coupons?.length ?? 0 }}</strong> mã voucher khả dụng</span>
            </span>
            <span class="sale-stat-pill">
              <i class="bi bi-truck text-danger"></i>
              <span>Miễn phí giao hàng đơn từ 1.000.000 ₫</span>
            </span>
          </div>
        </div>
      </section>

      <!-- Voucher Carousel Section -->
      @if ((saleData()?.coupons?.length ?? 0) > 0) {
        <section class="mb-4">
          <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
            <div>
              <h2 class="h5 font-serif fw-bold mb-0">
                <i class="bi bi-ticket-perforated text-danger me-2"></i>Mã Ưu Đãi Đang Áp Dụng
              </h2>
              <small class="text-muted">Sao chép mã và dán tại bước thanh toán để nhận thêm chiết khấu</small>
            </div>
            <div class="d-flex align-items-center gap-2">
              <button
                type="button"
                class="btn-carousel-nav"
                aria-label="Cuộn sang trái"
                (click)="scrollCoupons(-370)"
              >
                <i class="bi bi-chevron-left"></i>
              </button>
              <button
                type="button"
                class="btn-carousel-nav"
                aria-label="Cuộn sang phải"
                (click)="scrollCoupons(370)"
              >
                <i class="bi bi-chevron-right"></i>
              </button>
            </div>
          </div>

          <div class="coupon-carousel-track" #couponTrack>
            @for (c of saleData()!.coupons; track c.id) {
              <div class="coupon-carousel-item">
                <div class="coupon-card h-100">
                  <div class="flex-grow-1 min-w-0 overflow-hidden">
                    <span class="coupon-badge-code">{{ c.code }}</span>
                    <div class="fw-semibold text-dark small text-truncate" [title]="c.name">
                      {{ c.name }}
                    </div>
                    <div class="fs-8 text-muted mt-1 text-truncate" [title]="couponBenefitText(c)">
                      {{ couponBenefitText(c) }}
                      @if (c.minOrderValue) {
                        <span> · Đơn tối thiểu {{ c.minOrderValue | number: '1.0-0' }} ₫</span>
                      }
                    </div>
                    @if (c.endDate) {
                      <div class="fs-8 text-muted">HSD: {{ c.endDate | date: 'dd/MM/yyyy' }}</div>
                    }
                  </div>
                  <button
                    type="button"
                    class="btn-copy-code flex-shrink-0"
                    [class.copied]="copiedCode() === c.code"
                    (click)="copyCode(c.code)"
                  >
                    @if (copiedCode() === c.code) {
                      <i class="bi bi-check2 me-1"></i>Đã chép
                    } @else {
                      <i class="bi bi-clipboard me-1"></i>Sao chép
                    }
                  </button>
                </div>
              </div>
            }
          </div>
        </section>
      }

      <!-- Filter & Sort Toolbar -->
      <div class="sale-toolbar">
        <div class="sale-filter-tabs">
          <button type="button" class="sale-tab-btn" [class.active]="gender === 'ALL'" (click)="setGender('ALL')">
            Tất cả
          </button>
          <button type="button" class="sale-tab-btn" [class.active]="gender === 'FEMALE'" (click)="setGender('FEMALE')">
            Thời trang Nữ
          </button>
          <button type="button" class="sale-tab-btn" [class.active]="gender === 'MALE'" (click)="setGender('MALE')">
            Thời trang Nam
          </button>
          <button type="button" class="sale-tab-btn" [class.active]="gender === 'UNISEX'" (click)="setGender('UNISEX')">
            Unisex
          </button>
        </div>

        <div class="d-flex align-items-center gap-3 flex-wrap">
          <span class="fs-7 text-muted">
            Tìm thấy <strong class="text-dark">{{ saleData()?.totalCount ?? 0 }}</strong> sản phẩm ưu đãi
          </span>
          <select class="sale-sort-select" [(ngModel)]="sort" (ngModelChange)="load()">
            <option value="discount-desc">Giảm giá nhiều nhất</option>
            <option value="price-asc">Giá: Thấp đến Cao</option>
            <option value="price-desc">Giá: Cao đến Thấp</option>
          </select>
        </div>
      </div>

      <!-- Product Grid -->
      @if (loading()) {
        <div class="text-center py-5 text-muted">
          <div class="spinner-border spinner-border-sm me-2"></div>Đang tải sản phẩm ưu đãi...
        </div>
      } @else if ((saleData()?.products?.length ?? 0) === 0) {
        <div class="sale-empty-box">
          <i class="bi bi-tags display-5 text-muted d-block mb-3"></i>
          <h3 class="h5 font-serif mb-2">Hiện chưa có sản phẩm giảm giá trong mục này</h3>
          <p class="text-muted fs-7 mb-3">Vui lòng chuyển sang phân mục khác hoặc khám phá toàn bộ bộ sưu tập.</p>
          <a routerLink="/shop" class="btn btn-dark btn-sm rounded-0 px-4 py-2 text-uppercase fs-8 letter-spacing-1">
            Xem tất cả sản phẩm
          </a>
        </div>
      } @else {
        <div class="product-grid">
          @for (item of saleData()!.products; track item.id) {
            <app-product-card [product]="item" (wishlistToggle)="toggleWishlist($event)" />
          }
        </div>
      }

      <!-- Benefits Row -->
      <section class="sale-benefits-row">
        <div class="row g-4">
          <div class="col-md-4">
            <div class="benefit-item">
              <div class="benefit-icon"><i class="bi bi-arrow-repeat"></i></div>
              <div>
                <div class="fw-bold small text-dark">Đổi trả dễ dàng 30 ngày</div>
                <div class="fs-8 text-muted">Áp dụng cho mọi sản phẩm nguyên tem mác kể cả hàng ưu đãi.</div>
              </div>
            </div>
          </div>
          <div class="col-md-4">
            <div class="benefit-item">
              <div class="benefit-icon"><i class="bi bi-patch-check"></i></div>
              <div>
                <div class="fw-bold small text-dark">100% Chính hãng Atelier</div>
                <div class="fs-8 text-muted">Chất liệu cao cấp, kiểm duyệt đường may chuẩn mực trước khi giao.</div>
              </div>
            </div>
          </div>
          <div class="col-md-4">
            <div class="benefit-item">
              <div class="benefit-icon"><i class="bi bi-stars"></i></div>
              <div>
                <div class="fw-bold small text-dark">Trợ lý AI Stylist 24/7</div>
                <div class="fs-8 text-muted">Tư vấn phối đồ, chọn size và kiểm tra tồn kho tức thì.</div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class SaleComponent implements OnInit {
  private readonly storefront = inject(StorefrontService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);

  @ViewChild('couponTrack') couponTrack?: ElementRef<HTMLDivElement>;

  gender = 'ALL';
  sort = 'discount-desc';
  readonly loading = signal(true);
  readonly saleData = signal<SalePageResponse | null>(null);
  readonly copiedCode = signal<string | null>(null);
  private copyTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.load();
  }

  setGender(g: string): void {
    if (this.gender === g) return;
    this.gender = g;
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

  scrollCoupons(delta: number): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.couponTrack?.nativeElement.scrollBy({ left: delta, behavior: 'smooth' });
  }

  couponBenefitText(c: SaleCouponDto): string {
    if (c.discountType === 'PERCENT') {
      return c.maxDiscount
        ? `Giảm ${c.discountValue}% (tối đa ${c.maxDiscount.toLocaleString('vi-VN')} ₫)`
        : `Giảm ${c.discountValue}%`;
    }
    if (c.discountType === 'FREESHIP') {
      return `Miễn phí vận chuyển (tối đa ${c.discountValue.toLocaleString('vi-VN')} ₫)`;
    }
    return `Giảm ${c.discountValue.toLocaleString('vi-VN')} ₫`;
  }

  copyCode(code: string): void {
    if (isPlatformBrowser(this.platformId) && navigator.clipboard) {
      void navigator.clipboard.writeText(code);
    }
    this.copiedCode.set(code);
    if (this.copyTimer) clearTimeout(this.copyTimer);
    this.copyTimer = setTimeout(() => {
      if (this.copiedCode() === code) this.copiedCode.set(null);
    }, 2000);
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
