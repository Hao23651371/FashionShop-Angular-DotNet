import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { AccountProfileResponse } from './account.service';
@Component({
  selector: 'app-account-menu',
  imports: [RouterLink],
  styles: ':host {display:block}',
  template: `<div class="acc-card acc-menu">
    <div class="acc-label mb-2 pb-2 border-bottom">Danh mục tài khoản</div>
    <a
      routerLink="/account"
      [class.active]="active() === 'profile'"
      [attr.aria-current]="active() === 'profile' ? 'page' : null"
      ><i class="bi bi-person"></i> Thông tin cá nhân</a
    >
    <a routerLink="/orders">
      <i class="bi bi-bag-check"></i> Đơn hàng của tôi
      @if ((profile()?.orderCount ?? 0) > 0) {
        <span class="count">{{ profile()?.orderCount ?? 0 }}</span>
      }
    </a>
    <a
      routerLink="/account"
      [class.active]="active() === 'address'"
      [attr.aria-current]="active() === 'address' ? 'page' : null"
      [queryParams]="{ tab: 'address' }"
    >
      <i class="bi bi-geo-alt"></i> Sổ địa chỉ
    </a>
    <a
      routerLink="/wishlist"
      [class.active]="active() === 'wishlist'"
      [attr.aria-current]="active() === 'wishlist' ? 'page' : null"
    >
      <i class="bi bi-heart"></i> Sản phẩm yêu thích
      @if (favorites() > 0) {
        <span class="count">{{ favorites() }}</span>
      }
    </a>
    <a
      routerLink="/account/security"
      [class.active]="active() === 'security'"
      [attr.aria-current]="active() === 'security' ? 'page' : null"
      ><i class="bi bi-lock"></i> Cài đặt bảo mật</a
    >
    <hr class="my-2" />
    <button type="button" class="acc-menu-btn text-danger" (click)="logout()">
      <i class="bi bi-box-arrow-right"></i> Đăng xuất
    </button>
  </div> `,
})
export class AccountMenuComponent {
  readonly active = input.required<'profile' | 'address' | 'security' | 'wishlist'>();
  readonly profile = input<AccountProfileResponse | null>(null);
  readonly wishlistCount = input<number>();
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  readonly favorites = computed(
    () =>
      this.wishlistCount() ??
      this.profile()?.wishlistCount ??
      this.auth.currentUser()?.wishlistCount ??
      0,
  );
  logout(): void {
    this.auth.logout().subscribe(() => {
      this.toast.info('Đã đăng xuất.');
      void this.router.navigate(['/']);
    });
  }
}
