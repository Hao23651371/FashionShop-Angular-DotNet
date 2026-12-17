import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { AccountMenuComponent } from '../account/account-menu.component';
import { AccountService } from '../account/account.service';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ProductCardDto } from '../../core/models/api.models';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { resolveColorHex } from '../../core/utils/color-swatch.util';
import { StorefrontService } from '../storefront/storefront.service';

@Component({
  selector: 'app-wishlist',
  standalone: true,
  imports: [AccountMenuComponent, RouterLink, DecimalPipe],
  template: `
    <div class="container py-4 py-md-5 wishlist-page">
      <!-- Breadcrumb -->
      <nav aria-label="breadcrumb" class="mb-3">
        <ol class="breadcrumb fs-7 mb-0">
          <li class="breadcrumb-item">
            <a routerLink="/" class="text-decoration-none text-muted">Trang chủ</a>
          </li>
          <li class="breadcrumb-item">
            <a routerLink="/account" class="text-decoration-none text-muted">Tài khoản</a>
          </li>
          <li class="breadcrumb-item active text-dark" aria-current="page">Sản phẩm yêu thích</li>
        </ol>
      </nav>

      <div class="row g-4">
        <!-- LEFT ACCOUNT SIDEBAR (Legacy wishlist.html) -->
        <aside class="col-lg-3">
          <app-account-menu
            active="wishlist"
            [profile]="profile()"
            [wishlistCount]="loading() ? undefined : items().length"
          />
          <!-- Shopping Tips Box -->
          <div class="acc-card mt-3 p-3 bg-light border-0">
            <div class="d-flex align-items-center gap-2 mb-2">
              <i class="bi bi-bell text-warning"></i>
              <span class="fs-8 fw-bold letter-spacing-1 text-uppercase text-dark"
                >Mẹo mua sắm</span
              >
            </div>
            <p class="fs-8 text-muted mb-0">
              Sản phẩm yêu thích được lưu vĩnh viễn trên tài khoản của bạn. Bạn sẽ dễ dàng theo dõi
              khi sản phẩm có ưu đãi giảm giá hoặc sắp hết hàng!
            </p>
          </div>
        </aside>

        <!-- RIGHT CONTENT -->
        <section class="col-lg-9">
          <div
            class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4 pb-2 border-bottom"
          >
            <div>
              <h1 class="acc-title mb-1">
                Sản phẩm yêu thích
                <small class="text-muted fs-6">({{ items().length }} món)</small>
              </h1>
              <p class="acc-subtitle mb-0">
                Những mẫu thiết kế thời trang bạn đã lưu để xem lại hoặc mua sắm sau.
              </p>
            </div>
            @if (items().length > 0) {
              <div class="d-flex align-items-center gap-2">
                <button
                  type="button"
                  class="btn btn-outline-danger btn-sm px-3 fs-8 letter-spacing-1 text-uppercase"
                  (click)="clearAll()"
                >
                  <i class="bi bi-trash3 me-1"></i> Xóa tất cả
                </button>
                <a
                  routerLink="/shop"
                  class="btn btn-dark btn-sm px-3 fs-8 letter-spacing-1 text-uppercase"
                >
                  <i class="bi bi-bag-plus me-1"></i> Mua sắm thêm
                </a>
              </div>
            }
          </div>

          @if (loading()) {
            <div class="acc-card text-center py-5 text-muted">
              <div class="spinner-border spinner-border-sm me-2"></div>
              Đang tải danh sách yêu thích...
            </div>
          } @else if (items().length === 0) {
            <div class="acc-card text-center py-5">
              <div class="empty-icon-circle mb-3 mx-auto">
                <i class="bi bi-heart"></i>
              </div>
              <h3 class="font-serif mb-2 fs-4">Danh sách yêu thích đang trống</h3>
              <p class="text-muted fs-7 mb-4 mx-auto" style="max-width: 440px">
                Bạn chưa lưu sản phẩm nào vào danh sách yêu thích. Hãy khám phá những bộ sưu tập
                thời trang mới nhất của Atelier và thả tim món đồ bạn yêu thích nhé!
              </p>
              <a
                routerLink="/shop"
                class="btn btn-dark px-4 py-2 text-uppercase fs-7 letter-spacing-1 rounded-0"
              >
                <i class="bi bi-bag-heart me-2"></i> Khám phá bộ sưu tập ngay
              </a>
            </div>
          } @else {
            <div class="row row-cols-1 row-cols-sm-2 row-cols-md-3 g-3 g-lg-4">
              @for (p of items(); track p.id) {
                <div class="col">
                  <div class="wishlist-item-card">
                    <div class="wishlist-thumb-wrapper">
                      <a [routerLink]="['/shop', p.id]" class="wishlist-thumb-link">
                        <div class="wishlist-thumb">
                          @if (p.imageUrl) {
                            <img [src]="p.imageUrl" [alt]="p.name" loading="lazy" />
                          } @else {
                            <i class="bi bi-image"></i>
                          }
                        </div>
                      </a>

                      @if (p.soldOut) {
                        <span class="wishlist-badge soldout">HẾT HÀNG</span>
                      } @else if (p.onSale && p.discountPercent > 0) {
                        <span class="wishlist-badge">-{{ p.discountPercent }}%</span>
                      }

                      <button
                        type="button"
                        class="btn-wishlist-del"
                        title="Bỏ khỏi yêu thích"
                        aria-label="Bỏ khỏi yêu thích"
                        (click)="removeItem(p.id)"
                      >
                        <i class="bi bi-heart-fill"></i>
                      </button>
                    </div>

                    <div class="wishlist-info">
                      <span class="wishlist-cat">{{ p.categoryName }}</span>
                      <h3 class="wishlist-name">
                        <a [routerLink]="['/shop', p.id]">{{ p.name }}</a>
                      </h3>

                      <div class="wishlist-price">
                        @if (p.onSale && p.salePrice !== null) {
                          <span class="price-now sale">{{ p.salePrice | number: '1.0-0' }} ₫</span>
                          <span class="price-old">{{ p.price | number: '1.0-0' }} ₫</span>
                        } @else {
                          <span class="price-now">{{ p.price | number: '1.0-0' }} ₫</span>
                        }
                      </div>

                      @if (p.colors.length > 0) {
                        <div class="product-colors">
                          @for (c of p.colors; track c.name) {
                            <span
                              class="color-dot"
                              [style.background]="colorHex(c.name, c.hex)"
                              [title]="c.name"
                            ></span>
                          }
                        </div>
                      }

                      <div class="mt-auto pt-2 border-top">
                        @if (!p.soldOut) {
                          <a [routerLink]="['/shop', p.id]" class="btn-wishlist-action">
                            <span>Chọn size &amp; màu</span>
                            <i class="bi bi-arrow-right"></i>
                          </a>
                        } @else {
                          <button type="button" class="btn-wishlist-action disabled" disabled>
                            <span>Tạm hết hàng</span>
                          </button>
                        }
                      </div>
                    </div>
                  </div>
                </div>
              }
            </div>
          }
        </section>
      </div>
    </div>
  `,
})
export class WishlistComponent implements OnInit {
  private readonly storefront = inject(StorefrontService);
  private readonly auth = inject(AuthService);
  readonly profile = toSignal(
    inject(AccountService)
      .getProfile()
      .pipe(catchError(() => of(null))),
    { initialValue: null },
  );
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);

  readonly loading = signal(true);
  readonly items = signal<ProductCardDto[]>([]);

  colorHex(name: string, hex?: string | null): string {
    return resolveColorHex(name, hex);
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.storefront.getWishlist().subscribe({
      next: (res) => {
        this.items.set(res.items);
        this.auth.updateCounts({ wishlistCount: res.count });
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.toast.error('Không thể tải danh sách yêu thích.');
      },
    });
  }

  removeItem(productId: number): void {
    this.storefront.removeFromWishlist(productId).subscribe({
      next: (res) => {
        this.items.update((list) => list.filter((i) => i.id !== productId));
        this.auth.updateCounts({ wishlistCount: res.count });
        this.toast.info('Đã bỏ sản phẩm khỏi yêu thích.');
      },
      error: () => this.toast.error('Không thể xóa sản phẩm khỏi yêu thích.'),
    });
  }

  async clearAll(): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Xóa tất cả yêu thích',
      message:
        'Bạn có chắc chắn muốn xóa toàn bộ sản phẩm khỏi danh sách yêu thích không? Hành động này không thể hoàn tác.',
      confirmText: 'Xác nhận xóa',
      cancelText: 'Hủy bỏ',
      variant: 'danger',
    });
    if (!ok) return;

    this.storefront.clearWishlist().subscribe({
      next: () => {
        this.items.set([]);
        this.auth.updateCounts({ wishlistCount: 0 });
        this.toast.success('Đã xóa toàn bộ danh sách yêu thích.');
      },
      error: () => this.toast.error('Không thể xóa danh sách yêu thích.'),
    });
  }
}
