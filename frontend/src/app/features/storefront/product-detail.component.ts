import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import {
  ApiErrorResponse,
  ProductCardDto,
  ProductDetailDto,
  ProductVariantDto,
} from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';
import { resolveColorHex } from '../../core/utils/color-swatch.util';
import { ProductCardComponent } from '../../shared/components/product-card.component';
import { StorefrontService } from './storefront.service';

@Component({
  selector: 'app-product-detail',
  standalone: true,
  imports: [RouterLink, DecimalPipe, DatePipe, ProductCardComponent],
  template: `
    <div class="container py-4 py-md-5 product-detail-page">
      @if (loading()) {
        <div class="text-center py-5 text-muted">
          <div class="spinner-border spinner-border-sm me-2"></div>Đang tải chi tiết sản phẩm...
        </div>
      } @else if (notFound()) {
        <div class="custom-card p-5 text-center">
          <h2 class="h4 fw-bold font-serif mb-2">Không tìm thấy sản phẩm</h2>
          <p class="text-muted small mb-4">Sản phẩm này có thể đã ngừng kinh doanh hoặc không tồn tại.</p>
          <a routerLink="/shop" class="btn btn-dark rounded-0 px-4 py-2 text-uppercase fs-8 letter-spacing-1">
            Quay lại cửa hàng
          </a>
        </div>
      } @else if (product(); as p) {
        <!-- Breadcrumb -->
        <nav aria-label="breadcrumb" class="product-breadcrumb">
          <a routerLink="/">Trang chủ</a>
          <span class="separator"><i class="bi bi-chevron-right"></i></span>
          <a routerLink="/shop">Sản phẩm</a>
          <span class="separator"><i class="bi bi-chevron-right"></i></span>
          <a [routerLink]="['/shop']" [queryParams]="{ categoryId: p.categoryId }">{{ p.categoryName }}</a>
          <span class="separator"><i class="bi bi-chevron-right"></i></span>
          <span class="current">{{ p.name }}</span>
        </nav>

        <!-- Main Product Card -->
        <div class="product-main-card">
          <div class="row g-4 align-items-start">
            <!-- Left: Compact Gallery + Thumbnails -->
            <div class="col-md-5">
              <div class="detail-gallery-box">
                @if (activeImage() || p.imageUrl) {
                  <img [src]="activeImage() || p.imageUrl!" [alt]="p.name" class="detail-main-img" />
                } @else {
                  <i class="bi bi-image detail-img-placeholder"></i>
                }

                <div class="detail-badges">
                  @if (p.soldOut) {
                    <span class="detail-badge-soldout">HẾT HÀNG</span>
                  } @else if (p.onSale && p.discountPercent > 0) {
                    <span class="detail-badge-sale">-{{ p.discountPercent }}%</span>
                  }
                  @if (p.genderLabel) {
                    <span class="detail-badge-gender">{{ p.genderLabel }}</span>
                  }
                </div>

                <button
                  type="button"
                  class="btn-wishlist-float"
                  [class.active]="isWishlisted()"
                  (click)="toggleWishlist()"
                  [title]="isWishlisted() ? 'Bỏ khỏi yêu thích' : 'Thêm vào yêu thích'"
                  aria-label="Yêu thích"
                >
                  <i class="bi" [class.bi-heart-fill]="isWishlisted()" [class.bi-heart]="!isWishlisted()"></i>
                </button>
              </div>

              @if (galleryImages().length > 1) {
                <div class="detail-thumbnails-row d-flex justify-content-center gap-2 flex-wrap">
                  @for (img of galleryImages(); track img) {
                    <button
                      type="button"
                      class="thumb-square-btn"
                      [class.active]="activeImage() === img"
                      (click)="activeImage.set(img)"
                    >
                      <img [src]="img" [alt]="p.name" class="thumb-square-img" />
                    </button>
                  }
                </div>
              }
            </div>

            <!-- Right: Product Info & Variant Selector -->
            <div class="col-md-7">
              <div class="product-meta-header">
                <span class="product-category-tag">{{ p.categoryName }}</span>
                <span class="product-sku-tag">
                  SKU: {{ selectedVariant()?.sku || 'FS-' + p.id }}
                </span>
              </div>

              <h1 class="product-title-large">{{ p.name }}</h1>

              <!-- Price Row -->
              <div class="product-price-row">
                @if (p.onSale && p.salePrice !== null) {
                  <span class="price-current sale">{{ p.salePrice | number: '1.0-0' }} ₫</span>
                  <span class="price-old">{{ p.price | number: '1.0-0' }} ₫</span>
                  <span class="price-discount-tag">
                    Tiết kiệm {{ p.price - p.salePrice | number: '1.0-0' }} ₫
                  </span>
                } @else {
                  <span class="price-current">{{ p.price | number: '1.0-0' }} ₫</span>
                }
              </div>

              <!-- Color Swatches -->
              <div class="option-group-title">
                <span>Màu sắc: <span class="option-selected-val">{{ selectedColor() || 'Chưa chọn' }}</span></span>
              </div>
              <div class="color-swatches">
                @for (c of p.colors; track c.name) {
                  <label class="color-swatch-item" [title]="c.name">
                    <input
                      type="radio"
                      name="productColor"
                      [value]="c.name"
                      [checked]="selectedColor() === c.name"
                      (change)="selectColor(c.name)"
                    />
                    <span class="color-swatch-btn" [style.backgroundColor]="colorHex(c.name, c.hex)"></span>
                  </label>
                }
              </div>

              <!-- Size Selector + Size Guide Modal Trigger -->
              <div class="option-group-title">
                <span>Kích cỡ: <span class="option-selected-val">{{ selectedSize() || 'Chưa chọn' }}</span></span>
                <button type="button" class="size-guide-link" (click)="sizeGuideOpen.set(true)">
                  <i class="bi bi-rulers"></i>
                  <span>Hướng dẫn chọn size</span>
                </button>
              </div>
              <div class="size-options">
                @for (s of p.sizes; track s) {
                  <label class="size-option-item" [class.disabled]="!isSizeAvailableForColor(s)">
                    <input
                      type="radio"
                      name="productSize"
                      [value]="s"
                      [checked]="selectedSize() === s"
                      [disabled]="!isSizeAvailableForColor(s)"
                      (change)="selectSize(s)"
                    />
                    <span class="size-btn">{{ s }}</span>
                  </label>
                }
              </div>

              <!-- Stock Indicator -->
              @if (selectedVariant(); as v) {
                @if (v.inStock && v.stockQuantity > 0) {
                  <div class="stock-indicator in-stock">
                    <i class="bi bi-check-circle-fill"></i>
                    <span>Còn hàng — Sẵn sàng giao ({{ v.stockQuantity }} sản phẩm)</span>
                  </div>
                } @else {
                  <div class="stock-indicator out-of-stock">
                    <i class="bi bi-x-circle-fill"></i>
                    <span>Phiên bản màu &amp; size này hiện tạm hết hàng</span>
                  </div>
                }
              } @else {
                <div class="stock-indicator out-of-stock">
                  <i class="bi bi-exclamation-circle-fill"></i>
                  <span>Vui lòng chọn màu sắc và kích cỡ khả dụng</span>
                </div>
              }

              <!-- Quantity Controller -->
              <div class="option-group-title">
                <span>Số lượng</span>
              </div>
              <div class="quantity-controller">
                <button
                  type="button"
                  class="quantity-btn"
                  [disabled]="quantity() <= 1 || !canPurchase()"
                  (click)="changeQty(-1)"
                  aria-label="Giảm số lượng"
                >
                  −
                </button>
                <input type="text" class="quantity-input" [value]="quantity()" readonly aria-label="Số lượng" />
                <button
                  type="button"
                  class="quantity-btn"
                  [disabled]="!canPurchase() || quantity() >= (selectedVariant()?.stockQuantity ?? 1)"
                  (click)="changeQty(1)"
                  aria-label="Tăng số lượng"
                >
                  +
                </button>
              </div>

              <!-- Action Buttons -->
              <div class="action-buttons-wrap">
                <button
                  type="button"
                  class="btn-add-cart"
                  [disabled]="!canPurchase() || addingCart()"
                  (click)="addToCart()"
                >
                  <i class="bi bi-bag-plus"></i>
                  <span>@if (addingCart()) { Đang thêm... } @else { Thêm vào giỏ hàng }</span>
                </button>

                <button
                  type="button"
                  class="btn-buy-now"
                  [disabled]="!canPurchase()"
                  (click)="buyNow()"
                >
                  <i class="bi bi-lightning-charge"></i>
                  <span>Mua ngay</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Description & Product Specs Card -->
        <section class="detail-desc-card">
          <h2 class="detail-desc-title">Mô tả &amp; Thông số sản phẩm</h2>
          <div class="detail-desc-content">
            {{ p.description || 'Thiết kế tinh tế thuộc bộ sưu tập FashionShop Atelier với chất liệu tuyển chọn và đường may chuẩn mực.' }}
          </div>

          <table class="product-spec-table">
            <tbody>
              <tr>
                <th>Danh mục</th>
                <td>{{ p.categoryName }}</td>
              </tr>
              <tr>
                <th>Đối tượng</th>
                <td>{{ p.genderLabel }}</td>
              </tr>
              <tr>
                <th>Trạng thái</th>
                <td>{{ p.soldOut ? 'Tạm hết hàng' : 'Đang kinh doanh' }}</td>
              </tr>
              <tr>
                <th>Tổng tồn kho</th>
                <td>{{ p.totalStock }} sản phẩm</td>
              </tr>
              <tr>
                <th>Ngày ra mắt</th>
                <td>{{ p.createdAt | date: 'dd/MM/yyyy' }}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <!-- Related Products -->
        @if (relatedProducts().length > 0) {
          <section class="related-products-section">
            <h2 class="related-section-title">Sản phẩm tương tự</h2>
            <div class="related-products-grid">
              @for (item of relatedProducts(); track item.id) {
                <app-product-card [product]="item" [showWishlistBtn]="false" />
              }
            </div>
          </section>
        }
      }
    </div>

    <!-- Size Guide Modal (Legacy #sizeGuideModal) -->
    @if (sizeGuideOpen()) {
      <div class="modal fade show d-block" tabindex="-1" role="dialog" aria-modal="true" style="background: rgba(0, 0, 0, 0.52)" (click)="sizeGuideOpen.set(false)">
        <div class="modal-dialog modal-dialog-centered modal-lg" (click)="$event.stopPropagation()">
          <div class="modal-content rounded-0 border-0 shadow">
            <div class="modal-header border-bottom px-4 py-3">
              <div>
                <h5 class="modal-title font-serif fw-bold mb-0">
                  <i class="bi bi-rulers me-2"></i>Bảng hướng dẫn chọn size
                </h5>
                <small class="text-muted">Thông số chuẩn Fashion Shop Atelier (tính theo cm &amp; kg)</small>
              </div>
              <button type="button" class="btn-close" aria-label="Đóng" (click)="sizeGuideOpen.set(false)"></button>
            </div>
            <div class="modal-body p-4">
              <div class="table-responsive">
                <table class="table table-bordered align-middle text-center mb-3 small">
                  <thead class="table-light">
                    <tr>
                      <th>Size</th>
                      <th>Chiều cao (cm)</th>
                      <th>Cân nặng (kg)</th>
                      <th>Vòng ngực (cm)</th>
                      <th>Vòng eo (cm)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td class="fw-bold">S</td>
                      <td>150 – 160</td>
                      <td>42 – 50</td>
                      <td>82 – 86</td>
                      <td>64 – 68</td>
                    </tr>
                    <tr>
                      <td class="fw-bold">M</td>
                      <td>158 – 168</td>
                      <td>50 – 58</td>
                      <td>86 – 90</td>
                      <td>68 – 72</td>
                    </tr>
                    <tr>
                      <td class="fw-bold">L</td>
                      <td>165 – 174</td>
                      <td>58 – 67</td>
                      <td>90 – 96</td>
                      <td>72 – 78</td>
                    </tr>
                    <tr>
                      <td class="fw-bold">XL</td>
                      <td>170 – 180</td>
                      <td>67 – 76</td>
                      <td>96 – 102</td>
                      <td>78 – 84</td>
                    </tr>
                    <tr>
                      <td class="fw-bold">2XL</td>
                      <td>175 – 185</td>
                      <td>76 – 86</td>
                      <td>102 – 108</td>
                      <td>84 – 90</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p class="small text-muted mb-0">
                <i class="bi bi-info-circle me-1"></i>
                Nếu số đo của bạn nằm giữa 2 kích cỡ, hãy chọn size lớn hơn để mặc thoải mái hoặc nhắn cho Trợ lý AI ở góc phải để được tư vấn theo dáng người.
              </p>
            </div>
            <div class="modal-footer border-top-0 pt-0 px-4 pb-3">
              <button
                type="button"
                class="btn btn-dark rounded-0 px-4 fs-8 text-uppercase letter-spacing-1"
                (click)="sizeGuideOpen.set(false)"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class ProductDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly storefront = inject(StorefrontService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly notFound = signal(false);
  readonly product = signal<ProductDetailDto | null>(null);
  readonly relatedProducts = signal<ProductCardDto[]>([]);
  readonly isWishlisted = signal(false);

  readonly activeImage = signal<string | null>(null);
  readonly selectedColor = signal<string | null>(null);
  readonly selectedSize = signal<string | null>(null);
  readonly quantity = signal(1);
  readonly addingCart = signal(false);
  readonly sizeGuideOpen = signal(false);

  colorHex(name: string, hex?: string | null): string {
    return resolveColorHex(name, hex);
  }

  readonly galleryImages = computed<string[]>(() => {
    const p = this.product();
    if (!p) return [];
    const list = p.imageUrls?.length ? p.imageUrls : p.imageUrl ? [p.imageUrl] : [];
    return Array.from(new Set(list.filter(Boolean)));
  });

  readonly selectedVariant = computed<ProductVariantDto | null>(() => {
    const p = this.product();
    const color = this.selectedColor();
    const size = this.selectedSize();
    if (!p || !color || !size) return null;
    return p.variants.find((v) => v.color === color && v.size === size) ?? null;
  });

  readonly canPurchase = computed(() => {
    const v = this.selectedVariant();
    return Boolean(v && v.inStock && v.stockQuantity > 0);
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = Number(params.get('id'));
      if (!id) {
        this.notFound.set(true);
        this.loading.set(false);
        return;
      }
      this.loadProduct(id);
    });
  }

  isSizeAvailableForColor(size: string): boolean {
    const p = this.product();
    const color = this.selectedColor();
    if (!p || !color) return false;
    const variant = p.variants.find((v) => v.color === color && v.size === size);
    return Boolean(variant && variant.inStock && variant.stockQuantity > 0);
  }

  private loadProduct(id: number): void {
    this.loading.set(true);
    this.notFound.set(false);
    this.storefront.getProductDetail(id).subscribe({
      next: (res) => {
        this.product.set(res.product);
        this.relatedProducts.set(res.relatedProducts);
        this.isWishlisted.set(res.isWishlisted);
        this.activeImage.set(res.product.imageUrls[0] ?? res.product.imageUrl);

        const firstInStock =
          res.product.variants.find((v) => v.inStock && v.stockQuantity > 0) ??
          res.product.variants[0] ??
          null;
        this.selectedColor.set(firstInStock?.color ?? res.product.colors[0]?.name ?? null);
        this.selectedSize.set(firstInStock?.size ?? res.product.sizes[0] ?? null);
        this.quantity.set(1);
        this.loading.set(false);
      },
      error: () => {
        this.notFound.set(true);
        this.loading.set(false);
      },
    });
  }

  selectColor(color: string): void {
    this.selectedColor.set(color);
    this.quantity.set(1);
    const p = this.product();
    if (!p) return;
    // Auto-select first available size for this color if current size is out of stock
    const currentSize = this.selectedSize();
    if (!currentSize || !this.isSizeAvailableForColor(currentSize)) {
      const firstValid = p.sizes.find((s) => this.isSizeAvailableForColor(s));
      if (firstValid) {
        this.selectedSize.set(firstValid);
      }
    }
  }

  selectSize(size: string): void {
    if (!this.isSizeAvailableForColor(size)) return;
    this.selectedSize.set(size);
    this.quantity.set(1);
  }

  changeQty(delta: number): void {
    const max = this.selectedVariant()?.stockQuantity ?? 1;
    const next = Math.max(1, Math.min(max, this.quantity() + delta));
    this.quantity.set(next);
  }

  addToCart(): void {
    if (!this.auth.isAuthenticated()) {
      this.toast.info('Vui lòng đăng nhập để thêm sản phẩm vào giỏ hàng.');
      void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    const v = this.selectedVariant();
    if (!v) return;

    this.addingCart.set(true);
    this.storefront.addToCart(v.id, this.quantity()).subscribe({
      next: (res) => {
        this.addingCart.set(false);
        this.auth.updateCounts({ cartCount: res.cartCount });
        this.toast.success(res.message || 'Đã thêm sản phẩm vào giỏ hàng.');
      },
      error: (err: HttpErrorResponse) => {
        this.addingCart.set(false);
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể thêm vào giỏ hàng.');
      },
    });
  }

  buyNow(): void {
    const v = this.selectedVariant();
    if (!v) return;
    const targetUrl = `/checkout?variantId=${v.id}&quantity=${this.quantity()}`;
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: targetUrl } });
      return;
    }
    void this.router.navigate(['/checkout'], {
      queryParams: { variantId: v.id, quantity: this.quantity() },
    });
  }

  toggleWishlist(): void {
    const p = this.product();
    if (!p) return;
    if (!this.auth.isAuthenticated()) {
      this.toast.info('Vui lòng đăng nhập để lưu sản phẩm yêu thích.');
      void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    this.storefront.toggleWishlist(p.id).subscribe({
      next: (res) => {
        this.isWishlisted.set(res.liked);
        this.auth.updateCounts({ wishlistCount: res.count });
        this.toast.success(res.liked ? 'Đã thêm vào yêu thích.' : 'Đã bỏ khỏi yêu thích.');
      },
      error: () => this.toast.error('Không thể cập nhật yêu thích.'),
    });
  }
}
