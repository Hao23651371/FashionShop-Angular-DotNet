import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ApiErrorResponse, CartItemDto } from '../../core/models/api.models';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { CartService } from './cart.service';

@Component({
  selector: 'app-cart',
  standalone: true,
  imports: [RouterLink, DecimalPipe],
  template: `
    <div class="container py-4 py-md-5">
      <div class="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
        <div>
          <h1 class="h3 fw-bold brand-font mb-1">Giỏ hàng của bạn</h1>
          <p class="text-muted small mb-0">{{ cartCount() }} sản phẩm trong giỏ</p>
        </div>
        @if (items().length > 0) {
          <button type="button" class="btn btn-outline-danger btn-sm" (click)="clearAll()">
            <i class="bi bi-trash me-1"></i>Xóa toàn bộ giỏ
          </button>
        }
      </div>

      @if (loading()) {
        <div class="custom-card p-5 text-center text-muted">
          <div class="spinner-border spinner-border-sm me-2"></div>Đang tải giỏ hàng...
        </div>
      } @else if (items().length === 0) {
        <div class="custom-card p-5 text-center">
          <i class="bi bi-bag-x display-4 text-muted d-block mb-3"></i>
          <h5 class="fw-bold mb-2">Giỏ hàng đang trống</h5>
          <p class="text-muted small mb-4">Hãy thêm những sản phẩm yêu thích vào giỏ để tiến hành đặt hàng.</p>
          <a routerLink="/shop" class="btn btn-dark-custom btn-sm">Tiếp tục mua sắm</a>
        </div>
      } @else {
        <div class="row g-4">
          <div class="col-lg-8">
            <div class="custom-card overflow-hidden">
              @for (item of items(); track item.cartItemId) {
                <div class="p-3 p-md-4 border-bottom d-flex gap-3 align-items-center flex-wrap flex-sm-nowrap">
                  <a [routerLink]="['/shop', item.productId]" class="flex-shrink-0">
                    <img
                      [src]="item.imageUrl || '/images/logo.png'"
                      [alt]="item.productName"
                      class="rounded object-fit-cover bg-light"
                      style="width: 80px; height: 100px"
                    />
                  </a>

                  <div class="flex-grow-1 min-w-0">
                    <a [routerLink]="['/shop', item.productId]" class="fw-semibold text-dark text-decoration-none d-block text-truncate">
                      {{ item.productName }}
                    </a>
                    <div class="small text-muted mt-1">
                      Màu: <strong>{{ item.color }}</strong> • Size: <strong>{{ item.size }}</strong>
                      @if (item.sku) {
                        <span class="ms-2 font-monospace">({{ item.sku }})</span>
                      }
                    </div>
                    <div class="mt-2 d-flex align-items-baseline gap-2">
                      <span class="fw-bold text-dark">{{ item.unitPrice | number: '1.0-0' }}đ</span>
                      @if (item.onSale && item.originalPrice > item.unitPrice) {
                        <span class="small text-muted text-decoration-line-through">
                          {{ item.originalPrice | number: '1.0-0' }}đ
                        </span>
                      }
                      <span class="small text-muted ms-2">Tồn kho: {{ item.stockQuantity }}</span>
                    </div>
                  </div>

                  <div class="d-flex align-items-center gap-3">
                    <div class="input-group input-group-sm" style="width: 110px">
                      <button
                        type="button"
                        class="btn btn-outline-secondary"
                        [disabled]="busyId() === item.cartItemId"
                        (click)="changeQuantity(item, item.quantity - 1)"
                      >−</button>
                      <input type="text" class="form-control text-center fw-semibold" [value]="item.quantity" readonly />
                      <button
                        type="button"
                        class="btn btn-outline-secondary"
                        [disabled]="busyId() === item.cartItemId || item.quantity >= item.stockQuantity"
                        (click)="changeQuantity(item, item.quantity + 1)"
                      >+</button>
                    </div>

                    <div class="text-end" style="min-width: 100px">
                      <div class="fw-bold">{{ item.lineSubtotal | number: '1.0-0' }}đ</div>
                    </div>

                    <button
                      type="button"
                      class="btn btn-outline-danger btn-sm"
                      aria-label="Xóa sản phẩm"
                      (click)="removeItem(item)"
                    >
                      <i class="bi bi-trash"></i>
                    </button>
                  </div>
                </div>
              }
            </div>
          </div>

          <!-- Summary -->
          <div class="col-lg-4">
            <div class="custom-card p-4 sticky-top" style="top: 90px">
              <h2 class="h5 fw-bold mb-3">Tóm tắt đơn hàng</h2>
              <div class="d-flex justify-content-between mb-2 small">
                <span class="text-muted">Tạm tính ({{ cartCount() }} sản phẩm)</span>
                <span class="fw-semibold">{{ subtotal() | number: '1.0-0' }}đ</span>
              </div>
              <div class="d-flex justify-content-between mb-3 small">
                <span class="text-muted">Phí vận chuyển dự kiến</span>
                <span>30.000đ</span>
              </div>
              <hr />
              <div class="d-flex justify-content-between align-items-baseline mb-4">
                <span class="fw-bold">Tổng dự kiến</span>
                <span class="h5 fw-bold text-dark mb-0">{{ subtotal() + 30000 | number: '1.0-0' }}đ</span>
              </div>

              <a routerLink="/checkout" class="btn btn-dark-custom w-100 py-2 mb-2">
                Tiến hành thanh toán <i class="bi bi-arrow-right ms-1"></i>
              </a>
              <a routerLink="/shop" class="btn btn-outline-secondary w-100 btn-sm">
                Tiếp tục mua sắm
              </a>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class CartComponent implements OnInit {
  private readonly cartService = inject(CartService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);

  readonly loading = signal(true);
  readonly items = signal<CartItemDto[]>([]);
  readonly cartCount = signal(0);
  readonly subtotal = signal(0);
  readonly busyId = signal<number | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.cartService.getCart().subscribe({
      next: (res) => {
        this.items.set(res.items);
        this.cartCount.set(res.cartCount);
        this.subtotal.set(res.subtotal);
        this.auth.updateCounts({ cartCount: res.cartCount });
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.toast.error('Không thể tải giỏ hàng.');
      },
    });
  }

  changeQuantity(item: CartItemDto, nextQty: number): void {
    if (nextQty <= 0) {
      void this.removeItem(item);
      return;
    }
    this.busyId.set(item.cartItemId);
    this.cartService.updateQuantity(item.cartItemId, nextQty).subscribe({
      next: () => {
        this.busyId.set(null);
        this.load();
      },
      error: (err: HttpErrorResponse) => {
        this.busyId.set(null);
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể cập nhật số lượng.');
      },
    });
  }

  async removeItem(item: CartItemDto): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Xóa sản phẩm khỏi giỏ',
      message: `Xóa "${item.productName}" (${item.color} / ${item.size}) khỏi giỏ hàng?`,
      confirmText: 'Xóa',
      variant: 'danger',
    });
    if (!ok) return;

    this.cartService.removeItem(item.cartItemId).subscribe({
      next: () => {
        this.toast.info('Đã xóa sản phẩm khỏi giỏ hàng.');
        this.load();
      },
      error: () => this.toast.error('Không thể xóa sản phẩm.'),
    });
  }

  async clearAll(): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Xóa toàn bộ giỏ hàng',
      message: 'Bạn có chắc muốn xóa tất cả sản phẩm trong giỏ hàng?',
      confirmText: 'Xóa tất cả',
      variant: 'danger',
    });
    if (!ok) return;

    this.cartService.clearCart().subscribe({
      next: () => {
        this.items.set([]);
        this.cartCount.set(0);
        this.subtotal.set(0);
        this.auth.updateCounts({ cartCount: 0 });
        this.toast.success('Đã dọn sạch giỏ hàng.');
      },
      error: () => this.toast.error('Không thể xóa giỏ hàng.'),
    });
  }
}
