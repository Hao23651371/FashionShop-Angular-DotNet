import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="admin-app-layout">
      <aside class="admin-sidebar d-flex flex-column justify-content-between" [class.collapsed]="collapsed()">
        <div>
          <div class="sidebar-logo-area d-flex align-items-center gap-3 p-3 pb-4">
            <div class="brand-badge-red">
              <img src="/images/logo.png" alt="Fashion Shop" class="brand-logo-img" />
            </div>
            <div class="brand-title">
              <h6 class="m-0 fw-bold text-white">FASHION SHOP</h6>
              <small class="text-secondary font-monospace" style="font-size: 0.7rem">STUDIO &amp; ATELIER</small>
            </div>
            <button
              type="button"
              class="sidebar-toggle-btn ms-auto"
              aria-label="Thu gọn menu"
              (click)="collapsed.set(!collapsed())"
            >
              <i class="bi bi-list"></i>
            </button>
          </div>

          <div class="px-3 mb-2">
            <span class="sidebar-section-title">QUẢN LÝ CỬA HÀNG</span>
          </div>

          <nav class="sidebar-nav px-2">
            <ul class="nav flex-column gap-1">
              <li class="nav-item">
                <a class="nav-link d-flex align-items-center gap-2" routerLink="/admin/dashboard" routerLinkActive="active">
                  <i class="bi bi-grid-fill"></i>
                  <span>Tổng Quan</span>
                </a>
              </li>
              <li class="nav-item">
                <a class="nav-link d-flex align-items-center gap-2" routerLink="/admin/categories" routerLinkActive="active">
                  <i class="bi bi-boxes"></i>
                  <span>Quản lý Danh Mục</span>
                </a>
              </li>
              <li class="nav-item">
                <a class="nav-link d-flex align-items-center gap-2" routerLink="/admin/products" routerLinkActive="active">
                  <i class="bi bi-tag-fill"></i>
                  <span>Quản lý Sản phẩm</span>
                </a>
              </li>
              <li class="nav-item">
                <a class="nav-link d-flex align-items-center gap-2" routerLink="/admin/inventory" routerLinkActive="active">
                  <i class="bi bi-box-seam-fill"></i>
                  <span>Quản lý Kho</span>
                </a>
              </li>
              <li class="nav-item">
                <a class="nav-link d-flex align-items-center gap-2" routerLink="/admin/orders" routerLinkActive="active">
                  <i class="bi bi-bag-check-fill"></i>
                  <span>Quản lý Đơn hàng</span>
                </a>
              </li>
              <li class="nav-item">
                <a class="nav-link d-flex align-items-center gap-2" routerLink="/admin/statistics" routerLinkActive="active">
                  <i class="bi bi-bar-chart-line-fill"></i>
                  <span>Thống kê</span>
                </a>
              </li>
              <li class="nav-item">
                <a class="nav-link d-flex align-items-center gap-2" routerLink="/admin/coupons" routerLinkActive="active">
                  <i class="bi bi-ticket-perforated-fill"></i>
                  <span>Quản lý Mã giảm giá</span>
                </a>
              </li>
              <li class="nav-item">
                @if (auth.isAdmin()) {
                  <a class="nav-link d-flex align-items-center gap-2" routerLink="/admin/users" routerLinkActive="active">
                    <i class="bi bi-people-fill"></i>
                    <span>Quản lý Tài khoản</span>
                  </a>
                } @else {
                  <div
                    class="nav-link d-flex align-items-center justify-content-between text-secondary"
                    style="cursor: not-allowed; opacity: 0.55; user-select: none"
                    title="Chức năng chỉ dành cho Quản trị viên (ADMIN)"
                  >
                    <div class="d-flex align-items-center gap-2">
                      <i class="bi bi-people-fill"></i>
                      <span>Quản lý Tài khoản</span>
                    </div>
                    <span class="badge bg-secondary-subtle text-secondary border font-monospace" style="font-size: 0.65rem">
                      <i class="bi bi-lock-fill"></i> ADMIN
                    </span>
                  </div>
                }
              </li>
              <li class="nav-item">
                <a class="nav-link d-flex align-items-center gap-2" routerLink="/admin/settings" routerLinkActive="active">
                  <i class="bi bi-gear-fill"></i>
                  <span>Trợ giúp &amp; Thiết lập</span>
                </a>
              </li>
            </ul>
          </nav>
        </div>

        <div class="sidebar-footer p-3">
          <a
            routerLink="/admin/account"
            routerLinkActive="active"
            class="admin-user-card mb-2 d-flex align-items-center justify-content-between p-2 rounded text-decoration-none"
          >
            <div class="d-flex align-items-center gap-2 overflow-hidden">
              <div class="position-relative flex-shrink-0">
                <div class="admin-avatar-circle d-flex align-items-center justify-content-center text-white fw-bold">
                  <i class="bi bi-person-fill"></i>
                </div>
                <span class="status-indicator-green position-absolute bottom-0 end-0"></span>
              </div>
              <div class="admin-user-meta lh-sm text-truncate">
                <div class="text-white fw-semibold small text-truncate">
                  {{ auth.currentUser()?.fullName || auth.currentUser()?.email || 'Quản trị viên' }}
                </div>
                <small class="text-secondary" style="font-size: 0.72rem">
                  {{ auth.isAdmin() ? 'Quản trị viên (ADMIN)' : 'Nhân viên (STAFF)' }}
                </small>
              </div>
            </div>
            <i class="admin-user-chevron bi bi-chevron-right text-secondary ms-1" style="font-size: 0.75rem"></i>
          </a>

          <a routerLink="/" class="sidebar-link-muted d-flex align-items-center gap-2 text-decoration-none mb-1">
            <i class="bi bi-shop"></i>
            <span>Xem cửa hàng</span>
          </a>

          <button
            type="button"
            class="sidebar-link-muted sidebar-link-logout d-flex align-items-center gap-2"
            (click)="logout()"
          >
            <i class="bi bi-box-arrow-right"></i>
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      <div class="admin-main-wrapper">
        <main class="admin-content">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
})
export class AdminLayoutComponent {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly collapsed = signal(false);

  logout(): void {
    this.auth.logout().subscribe(() => {
      this.toast.info('Đã đăng xuất khỏi cổng quản trị.');
      void this.router.navigate(['/login']);
    });
  }
}
