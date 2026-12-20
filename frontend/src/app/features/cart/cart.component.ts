import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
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
  templateUrl: './cart.component.html',
  styleUrl: './cart.component.css',
})
export class CartComponent implements OnInit {
  private readonly cartService = inject(CartService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);

  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly items = signal<CartItemDto[]>([]);
  readonly insufficientStock = computed(() =>
    this.items().some(item => item.quantity > item.stockQuantity),
  );
  readonly cartCount = signal(0);
  readonly subtotal = signal(0);
  readonly shippingFee = signal(0);
  readonly busyId = signal<number | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.failed.set(false);
    this.loading.set(true);
    this.cartService.getCart().subscribe({
      next: (res) => {
        this.items.set(res.items);
        this.cartCount.set(res.cartCount);
        this.subtotal.set(res.subtotal);
        this.shippingFee.set(res.shippingFee);
        this.auth.updateCounts({ cartCount: res.cartCount });
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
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
        if (err.status === 409 || err.status === 404) this.load();
        this.toast.error(
          (err.error as ApiErrorResponse)?.message || 'Không thể cập nhật số lượng.',
        );
      },
    });
  }

  async removeItem(item: CartItemDto): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Xóa sản phẩm',
      message: `Bạn có chắc chắn muốn xóa "${item.productName}" (${item.color} / Size ${item.size}) khỏi giỏ hàng?`,
      confirmText: 'Đồng ý xóa',
      cancelText: 'Hủy',
      variant: 'danger',
    });
    if (!ok) return;

    this.busyId.set(item.cartItemId);
    this.cartService.removeItem(item.cartItemId).subscribe({
      complete: () => this.busyId.set(null),
      next: () => {
        this.toast.info('Đã xóa sản phẩm khỏi giỏ hàng.');
        this.load();
      },
      error: () => {
        this.busyId.set(null);
        this.toast.error('Không thể xóa sản phẩm.');
      },
    });
  }

  async clearAll(): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Dọn sạch giỏ hàng',
      message: 'Bạn có chắc chắn muốn xóa tất cả sản phẩm đang có trong giỏ hàng không?',
      confirmText: 'Xóa tất cả',
      cancelText: 'Hủy',
      variant: 'danger',
    });
    if (!ok) return;

    this.busyId.set(-1);
    this.cartService.clearCart().subscribe({
      complete: () => this.busyId.set(null),
      next: () => {
        this.items.set([]);
        this.cartCount.set(0);
        this.subtotal.set(0);
        this.shippingFee.set(0);
        this.auth.updateCounts({ cartCount: 0 });
        this.toast.success('Đã dọn sạch giỏ hàng.');
      },
      error: () => {
        this.busyId.set(null);
        this.toast.error('Không thể xóa giỏ hàng.');
      },
    });
  }
}
