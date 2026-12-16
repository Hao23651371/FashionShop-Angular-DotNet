import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ProductCardDto } from '../../core/models/api.models';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { ProductCardComponent } from '../../shared/components/product-card.component';
import { StorefrontService } from '../storefront/storefront.service';

@Component({
  selector: 'app-wishlist',
  standalone: true,
  imports: [RouterLink, ProductCardComponent],
  template: `
    <div class="container py-4 py-md-5">
      <div class="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
        <div>
          <h1 class="h3 fw-bold brand-font mb-1">Danh sách yêu thích</h1>
          <p class="text-muted small mb-0">{{ items().length }} sản phẩm đã lưu</p>
        </div>
        @if (items().length > 0) {
          <button type="button" class="btn btn-outline-danger btn-sm" (click)="clearAll()">
            <i class="bi bi-trash me-1"></i>Xóa tất cả
          </button>
        }
      </div>

      @if (loading()) {
        <div class="text-center py-5 text-muted">
          <div class="spinner-border spinner-border-sm me-2"></div>Đang tải danh sách yêu thích...
        </div>
      } @else if (items().length === 0) {
        <div class="custom-card p-5 text-center">
          <i class="bi bi-heart display-4 text-muted d-block mb-3"></i>
          <h5 class="fw-bold mb-2">Danh sách yêu thích đang trống</h5>
          <p class="text-muted small mb-4">Thả tim những thiết kế bạn thích để dễ dàng xem lại sau.</p>
          <a routerLink="/shop" class="btn btn-dark-custom btn-sm">Khám phá cửa hàng</a>
        </div>
      } @else {
        <div class="row row-cols-2 row-cols-md-3 row-cols-lg-4 g-3 g-md-4">
          @for (item of items(); track item.id) {
            <div class="col">
              <app-product-card
                [product]="item"
                [wishlisted]="true"
                (wishlistToggle)="removeItem($event)"
              />
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class WishlistComponent implements OnInit {
  private readonly storefront = inject(StorefrontService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);

  readonly loading = signal(true);
  readonly items = signal<ProductCardDto[]>([]);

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
      title: 'Xóa toàn bộ yêu thích',
      message: 'Bạn có chắc muốn xóa tất cả sản phẩm trong danh sách yêu thích?',
      confirmText: 'Xóa tất cả',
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
