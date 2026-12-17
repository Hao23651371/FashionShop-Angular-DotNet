import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/services/toast.service';

const PAGE_TITLES: { prefix: string; title: string }[] = [
  { prefix: '/admin/dashboard', title: 'Tổng Quan' },
  { prefix: '/admin/categories', title: 'Quản lý Danh Mục' },
  { prefix: '/admin/products/new', title: 'Thêm sản phẩm mới' },
  { prefix: '/admin/products/', title: 'Chỉnh sửa sản phẩm' },
  { prefix: '/admin/products', title: 'Quản lý Sản phẩm' },
  { prefix: '/admin/inventory', title: 'Quản lý Kho' },
  { prefix: '/admin/orders/', title: 'Chi tiết Đơn hàng' },
  { prefix: '/admin/orders', title: 'Quản lý Đơn hàng' },
  { prefix: '/admin/statistics', title: 'Thống kê doanh thu' },
  { prefix: '/admin/coupons', title: 'Quản lý Mã giảm giá' },
  { prefix: '/admin/users', title: 'Quản lý Tài khoản' },
  { prefix: '/admin/account', title: 'Hồ sơ quản trị viên' },
];

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="admin-app-layout" [class.sidebar-collapsed]="collapsed()">
      <!-- Mobile backdrop -->
      @if (mobileOpen()) {
        <div class="admin-sidebar-backdrop d-lg-none" (click)="mobileOpen.set(false)"></div>
      }

      <!-- 1. LEFT SIDEBAR (1:1 legacy admin-sidebar.html) -->
      <aside
        class="admin-sidebar d-flex flex-column justify-content-between"
        [class.collapsed]="collapsed()"
        [class.show]="mobileOpen()"
      >
        <div>
          <div class="sidebar-logo-area d-flex align-items-center gap-3 p-3 pb-4">
            <div class="brand-badge-red">
              <img src="/images/logo.png" alt="Fashion Shop" class="brand-logo-img" />
            </div>
            <div class="brand-title">
              <h6 class="m-0 fw-bold text-white tracking-wide">FASHION SHOP</h6>
              <small class="text-secondary font-monospace" style="font-size: 0.7rem"
                >STUDIO &amp; ATELIER</small
              >
            </div>
            <button
              type="button"
              class="sidebar-toggle-btn ms-auto"
              aria-label="Thu gọn menu"
              (click)="toggleSidebar()"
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
                <a
                  class="nav-link d-flex align-items-center justify-content-between"
                  routerLink="/admin/dashboard"
                  routerLinkActive="active"
                  (click)="mobileOpen.set(false)"
                >
                  <div class="d-flex align-items-center gap-2">
                    <i class="bi bi-grid-fill"></i>
                    <span>Tổng Quan</span>
                  </div>
                </a>
              </li>
              <li class="nav-item">
                <a
                  class="nav-link d-flex align-items-center justify-content-between"
                  routerLink="/admin/categories"
                  routerLinkActive="active"
                  (click)="mobileOpen.set(false)"
                >
                  <div class="d-flex align-items-center gap-2">
                    <i class="bi bi-boxes"></i>
                    <span>Quản lý Danh Mục</span>
                  </div>
                </a>
              </li>
              <li class="nav-item">
                <a
                  class="nav-link d-flex align-items-center justify-content-between"
                  routerLink="/admin/products"
                  routerLinkActive="active"
                  (click)="mobileOpen.set(false)"
                >
                  <div class="d-flex align-items-center gap-2">
                    <i class="bi bi-tag-fill"></i>
                    <span>Quản lý Sản phẩm</span>
                  </div>
                </a>
              </li>
              <li class="nav-item">
                <a
                  class="nav-link d-flex align-items-center justify-content-between"
                  routerLink="/admin/inventory"
                  routerLinkActive="active"
                  (click)="mobileOpen.set(false)"
                >
                  <div class="d-flex align-items-center gap-2">
                    <i class="bi bi-box-seam-fill"></i>
                    <span>Quản lý Kho</span>
                  </div>
                </a>
              </li>
              <li class="nav-item">
                <a
                  class="nav-link d-flex align-items-center justify-content-between"
                  routerLink="/admin/orders"
                  routerLinkActive="active"
                  (click)="mobileOpen.set(false)"
                >
                  <div class="d-flex align-items-center gap-2">
                    <i class="bi bi-bag-check-fill"></i>
                    <span>Quản lý Đơn hàng</span>
                  </div>
                </a>
              </li>
              <li class="nav-item">
                <a
                  class="nav-link d-flex align-items-center justify-content-between"
                  routerLink="/admin/statistics"
                  routerLinkActive="active"
                  (click)="mobileOpen.set(false)"
                >
                  <div class="d-flex align-items-center gap-2">
                    <i class="bi bi-bar-chart-line-fill"></i>
                    <span>Thống kê</span>
                  </div>
                </a>
              </li>
              <li class="nav-item">
                <a
                  class="nav-link d-flex align-items-center justify-content-between"
                  routerLink="/admin/coupons"
                  routerLinkActive="active"
                  (click)="mobileOpen.set(false)"
                >
                  <div class="d-flex align-items-center gap-2">
                    <i class="bi bi-ticket-perforated-fill"></i>
                    <span>Quản lý Mã giảm giá</span>
                  </div>
                </a>
              </li>
              <li class="nav-item">
                @if (auth.isAdmin()) {
                  <a
                    class="nav-link d-flex align-items-center justify-content-between"
                    routerLink="/admin/users"
                    routerLinkActive="active"
                    (click)="mobileOpen.set(false)"
                  >
                    <div class="d-flex align-items-center gap-2">
                      <i class="bi bi-people-fill"></i>
                      <span>Quản lý Tài khoản</span>
                    </div>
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
                    <span
                      class="badge bg-secondary-subtle text-secondary border font-monospace"
                      style="font-size: 0.65rem"
                    >
                      <i class="bi bi-lock-fill"></i> ADMIN
                    </span>
                  </div>
                }
              </li>
            </ul>
          </nav>
        </div>

        <div class="sidebar-footer p-3">
          <a
            routerLink="/admin/account"
            routerLinkActive="active"
            class="admin-user-card mb-2 d-flex align-items-center justify-content-between p-2 rounded text-decoration-none"
            title="Trang tài khoản đăng nhập"
            (click)="mobileOpen.set(false)"
          >
            <div class="d-flex align-items-center gap-2 overflow-hidden">
              <div class="position-relative flex-shrink-0">
                <div
                  class="admin-avatar-circle d-flex align-items-center justify-content-center text-white fw-bold"
                >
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
            <i
              class="admin-user-chevron bi bi-chevron-right text-secondary ms-1"
              style="font-size: 0.75rem"
            ></i>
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

      <!-- 2. RIGHT MAIN WORKSPACE + TOPBAR (1:1 legacy admin-base.html) -->
      <div class="admin-main-wrapper">
        <header
          class="admin-topbar d-flex justify-content-between align-items-center px-4 py-3 bg-white border-bottom"
        >
          <div class="d-flex align-items-center gap-3">
            <button
              class="btn btn-sm btn-outline-secondary sidebar-open-btn"
              type="button"
              aria-label="Mở menu"
              (click)="openSidebar()"
            >
              <i class="bi bi-list fs-5"></i>
            </button>
            <h5 class="m-0 fw-bold text-dark">{{ pageTitle() }}</h5>
          </div>

          <div class="d-flex align-items-center gap-3">
            <a
              routerLink="/admin/account"
              class="text-decoration-none d-flex align-items-center gap-2 bg-light px-3 py-1 rounded-pill border text-dark"
            >
              @if (auth.isAdmin()) {
                <i class="bi bi-shield-lock text-primary"></i>
              } @else {
                <i class="bi bi-person-badge-fill" style="color: #6f42c1"></i>
              }
              <span class="small fw-semibold">
                {{
                  auth.currentUser()?.fullName || (auth.isAdmin() ? 'Quản trị viên' : 'Nhân viên')
                }}
              </span>
            </a>
          </div>
        </header>

        <main class="admin-content-container p-2 p-md-4">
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
  readonly mobileOpen = signal(false);
  private readonly currentUrl = signal(this.router.url);

  readonly pageTitle = computed(() => {
    const url = this.currentUrl();
    const match = PAGE_TITLES.find((item) => url.startsWith(item.prefix));
    return match ? match.title : 'Tổng Quan';
  });

  constructor() {
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((e) => this.currentUrl.set(e.urlAfterRedirects));
  }

  toggleSidebar(): void {
    if (typeof window !== 'undefined' && window.innerWidth < 992) {
      this.mobileOpen.set(!this.mobileOpen());
    } else {
      this.collapsed.set(!this.collapsed());
    }
  }

  openSidebar(): void {
    if (typeof window !== 'undefined' && window.innerWidth < 992) {
      this.collapsed.set(false);
      this.mobileOpen.set(true);
    } else {
      this.collapsed.set(false);
    }
  }

  logout(): void {
    this.auth.logout().subscribe(() => {
      this.toast.info('Đã đăng xuất khỏi cổng quản trị.');
      void this.router.navigate(['/login']);
    });
  }
}
