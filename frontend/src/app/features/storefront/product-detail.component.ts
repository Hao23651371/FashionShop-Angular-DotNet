import { DecimalPipe } from '@angular/common';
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
import { ProductCardComponent } from '../../shared/components/product-card.component';
import { StorefrontService } from './storefront.service';

@Component({
  selector: 'app-product-detail',
  standalone: true,
  imports: [RouterLink, DecimalPipe, ProductCardComponent],
  template: `
    <div class="container py-4 py-md-5">
      @if (loading()) {
        <div class="text-center py-5 text-muted">
          <div class="spinner-border spinner-border-sm me-2"></div>Đang tải chi tiết sản phẩm...
        </div>
      } @else if (notFound()) {
        <div class="custom-card p-5 text-center">
          <h2 class="h4 fw-bold mb-2">Không tìm thấy sản phẩm</h2>
          <p class="text-muted small mb-4">Sản phẩm này có thể đã ngừng kinh doanh hoặc không tồn tại.</p>
          <a routerLink="/shop" class="btn btn-dark-custom btn-sm">Quay lại cửa hàng</a>
        </div>
      } @else if (product(); as p) {
        <nav aria-label="breadcrumb" class="mb-4 small">
          <ol class="breadcrumb mb-0">
            <li class="breadcrumb-item"><a routerLink="/" class="text-decoration-none text-muted">Trang chủ</a></li>
            <li class="breadcrumb-item"><a routerLink="/shop" class="text-decoration-none text-muted">Cửa hàng</a></li>
            <li class="breadcrumb-item active text-dark">{{ p.name }}</li>
          </ol>
        </nav>

        <div class="row g-4 g-lg-5 mb-5">
          <!-- Gallery -->
          <div class="col-lg-6">
            <div class="custom-card overflow-hidden mb-3 bg-light" style="aspect-ratio: 4/5">
              <img
                [src]="activeImage() || p.imageUrl || '/images/logo.png'"
                [alt]="p.name"
                class="w-100 h-100 object-fit-cover"
              />
            </div>
            @if (p.imageUrls.length > 1) {
              <div class="d-flex gap-2 overflow-auto pb-1">
                @for (img of p.imageUrls; track img) {
                  <button
                    type="button"
                    class="p-0 border rounded overflow-hidden flex-shrink-0"
                    [class.border-dark]="activeImage() === img"
                    [class.border-2]="activeImage() === img"
                    style="width: 72px; height: 90px"
                    (click)="activeImage.set(img)"
                  >
                    <img [src]="img" [alt]="p.name" class="w-100 h-100 object-fit-cover" />
                  </button>
                }
              </div>
            }
          </div>

          <!-- Info & Variant Selector -->
          <div class="col-lg-6">
            <div class="d-flex align-items-center gap-2 mb-2">
              <span class="badge bg-light text-dark border">{{ p.categoryName }}</span>
              <span class="badge bg-light text-secondary border">{{ p.genderLabel }}</span>
              @if (p.onSale && p.discountPercent > 0) {
                <span class="badge bg-danger">-{{ p.discountPercent }}%</span>
              }
            </div>

            <h1 class="h2 fw-bold brand-font mb-3">{{ p.name }}</h1>

            <div class="d-flex align-items-baseline gap-3 mb-4">
              @if (p.onSale && p.salePrice !== null) {
                <span class="h3 fw-bold text-danger mb-0">{{ p.salePrice | number: '1.0-0' }}đ</span>
                <span class="h5 text-muted text-decoration-line-through mb-0">{{ p.price | number: '1.0-0' }}đ</span>
              } @else {
                <span class="h3 fw-bold text-dark mb-0">{{ p.price | number: '1.0-0' }}đ</span>
              }
            </div>

            <!-- Color Picker -->
            <div class="mb-4">
              <div class="small fw-semibold mb-2">
                Màu sắc: <span class="text-muted fw-normal">{{ selectedColor() || 'Chọn màu' }}</span>
              </div>
              <div class="d-flex flex-wrap gap-2">
                @for (c of p.colors; track c.name) {
                  <button
                    type="button"
                    class="btn btn-sm d-inline-flex align-items-center gap-2 rounded-pill px-3"
                    [class.btn-dark]="selectedColor() === c.name"
                    [class.btn-outline-secondary]="selectedColor() !== c.name"
                    (click)="selectColor(c.name)"
                  >
                    <span class="rounded-circle border" [style.backgroundColor]="c.hex" style="width: 14px; height: 14px"></span>
                    <span>{{ c.name }}</span>
                  </button>
                }
              </div>
            </div>

            <!-- Size Picker -->
            <div class="mb-4">
              <div class="small fw-semibold mb-2">
                Kích cỡ: <span class="text-muted fw-normal">{{ selectedSize() || 'Chọn size' }}</span>
              </div>
              <div class="d-flex flex-wrap gap-2">
                @for (s of p.sizes; track s) {
                  <button
                    type="button"
                    class="btn btn-sm px-3"
                    [class.btn-dark]="selectedSize() === s"
                    [class.btn-outline-dark]="selectedSize() !== s"
                    (click)="selectSize(s)"
                  >
                    {{ s }}
                  </button>
                }
              </div>
            </div>

            <!-- SKU & Stock Status -->
            <div class="p-3 rounded-3 bg-light border mb-4 small">
              @if (selectedVariant(); as v) {
                <div class="d-flex justify-content-between align-items-center">
                  <span>Mã SKU: <strong>{{ v.sku || '#' + v.id }}</strong></span>
                  @if (v.inStock && v.stockQuantity > 0) {
                    <span class="text-success fw-semibold">
                      <i class="bi bi-check-circle me-1"></i>Còn {{ v.stockQuantity }} sản phẩm
                    </span>
                  } @else {
                    <span class="text-danger fw-semibold">
                      <i class="bi bi-x-circle me-1"></i>Hết hàng
                    </span>
                  }
                </div>
              } @else {
                <span class="text-muted">Vui lòng chọn cặp màu sắc &amp; kích cỡ khả dụng.</span>
              }
            </div>

            <!-- Quantity & Actions -->
            <div class="d-flex align-items-center gap-3 mb-4 flex-wrap">
              <div class="input-group" style="width: 130px">
                <button type="button" class="btn btn-outline-secondary" (click)="changeQty(-1)" [disabled]="quantity() <= 1">−</button>
                <input type="text" class="form-control text-center fw-semibold" [value]="quantity()" readonly />
                <button
                  type="button"
                  class="btn btn-outline-secondary"
                  (click)="changeQty(1)"
                  [disabled]="!selectedVariant() || quantity() >= (selectedVariant()?.stockQuantity ?? 1)"
                >+</button>
              </div>

              <button
                type="button"
                class="btn btn-dark-custom flex-grow-1 py-2"
                [disabled]="!canPurchase() || addingCart()"
                (click)="addToCart()"
              >
                <i class="bi bi-bag-plus me-2"></i>
                @if (addingCart()) { Đang thêm... } @else { Thêm vào giỏ hàng }
              </button>

              <button
                type="button"
                class="btn btn-outline-dark py-2 px-4"
                [disabled]="!canPurchase()"
                (click)="buyNow()"
              >
                Mua ngay
              </button>

              <button
                type="button"
                class="btn btn-outline-danger py-2 px-3"
                (click)="toggleWishlist()"
                [title]="isWishlisted() ? 'Bỏ yêu thích' : 'Yêu thích'"
              >
                <i class="bi" [class.bi-heart-fill]="isWishlisted()" [class.bi-heart]="!isWishlisted()"></i>
              </button>
            </div>

            <!-- Description -->
            <div class="border-top pt-4">
              <h2 class="h6 fw-bold text-uppercase mb-2">Mô tả sản phẩm</h2>
              <p class="text-muted small mb-0" style="white-space: pre-line">
                {{ p.description || 'Thiết kế tinh tế thuộc bộ sưu tập FashionShop Atelier.' }}
              </p>
            </div>
          </div>
        </div>

        <!-- Related Products -->
        @if (relatedProducts().length > 0) {
          <section class="border-top pt-5">
            <h2 class="h4 fw-bold brand-font mb-4">Sản phẩm tương tự</h2>
            <div class="row row-cols-2 row-cols-md-4 g-3 g-md-4">
              @for (item of relatedProducts(); track item.id) {
                <div class="col">
                  <app-product-card [product]="item" [showWishlistBtn]="false" />
                </div>
              }
            </div>
          </section>
        }
      }
    </div>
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
  }

  selectSize(size: string): void {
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
