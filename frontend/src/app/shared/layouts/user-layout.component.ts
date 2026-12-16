import { DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, OnDestroy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { API_CONFIG } from '../../core/config/api.config';
import { ProductSearchSuggestionDto } from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';
import { ChatbotWidgetComponent } from '../../features/chatbot/chatbot-widget.component';

@Component({
  selector: 'app-user-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FormsModule, DecimalPipe, ChatbotWidgetComponent],
  template: `
    <div class="customer-site">
      <header class="site-header sticky-top">
        <nav class="navbar navbar-expand-lg site-navbar">
          <div class="container">
            <a class="navbar-brand d-flex align-items-center gap-2 text-decoration-none" routerLink="/">
              <img src="/images/logo.png" alt="FashionShop" class="site-brand-logo" />
              <span class="site-brand-name">FashionShop</span>
            </a>

            <button
              class="navbar-toggler border-0"
              type="button"
              data-bs-toggle="collapse"
              data-bs-target="#mainSiteNavbar"
              aria-label="Mở menu"
            >
              <span class="navbar-toggler-icon"></span>
            </button>

            <div class="collapse navbar-collapse" id="mainSiteNavbar">
              <ul class="navbar-nav mx-auto site-nav-links align-items-lg-center">
                <li class="nav-item">
                  <a
                    class="nav-link"
                    routerLink="/"
                    routerLinkActive="active"
                    [routerLinkActiveOptions]="{ exact: true }"
                  >
                    Trang chủ
                  </a>
                </li>
                <li class="nav-item">
                  <a class="nav-link" routerLink="/shop" routerLinkActive="active">Cửa hàng</a>
                </li>
                <li class="nav-item">
                  <a
                    class="nav-link d-inline-flex align-items-center gap-1"
                    routerLink="/sale"
                    routerLinkActive="active"
                  >
                    <span>Sale</span>
                    <span class="sale-hot-badge">HOT</span>
                  </a>
                </li>
              </ul>

              <div class="site-actions d-flex align-items-center gap-3">
                <!-- Live Search 3 tầng -->
                <div class="site-search-wrap position-relative">
                  <form class="site-search" (ngSubmit)="submitSearch()">
                    <i class="bi bi-search"></i>
                    <input
                      type="search"
                      name="q"
                      [ngModel]="searchQuery()"
                      (ngModelChange)="onSearchInput($event)"
                      (focus)="showDropdown.set(true)"
                      (blur)="closeDropdownDelayed()"
                      placeholder="Tìm sản phẩm, phong cách..."
                      autocomplete="off"
                    />
                  </form>

                  @if (showDropdown() && suggestions().length > 0) {
                    <div class="search-dropdown">
                      @for (item of suggestions(); track item.id) {
                        <a
                          class="search-item"
                          [routerLink]="['/shop', item.id]"
                          (mousedown)="showDropdown.set(false)"
                        >
                          <img
                            [src]="item.imageUrl || '/images/logo.png'"
                            [alt]="item.name"
                          />
                          <div class="flex-grow-1 min-w-0">
                            <small class="d-block">{{ item.categoryName }}</small>
                            <div class="search-name text-truncate">{{ item.name }}</div>
                            <div class="search-price text-dark">
                              @if (item.onSale && item.salePrice !== null) {
                                <span class="text-danger me-2">
                                  {{ item.salePrice | number: '1.0-0' }}đ
                                </span>
                                <span class="text-muted text-decoration-line-through small fw-normal">
                                  {{ item.price | number: '1.0-0' }}đ
                                </span>
                              } @else {
                                {{ item.price | number: '1.0-0' }}đ
                              }
                            </div>
                          </div>
                        </a>
                      }
                    </div>
                  }
                </div>

                <!-- Wishlist -->
                <a routerLink="/wishlist" class="site-icon-btn" aria-label="Danh sách yêu thích">
                  <i class="bi bi-heart"></i>
                  @if (auth.wishlistCount() > 0) {
                    <span class="site-badge">{{ auth.wishlistCount() }}</span>
                  }
                </a>

                <!-- Cart -->
                <a routerLink="/cart" class="site-icon-btn" aria-label="Giỏ hàng">
                  <i class="bi bi-bag"></i>
                  @if (auth.cartCount() > 0) {
                    <span class="site-badge">{{ auth.cartCount() }}</span>
                  }
                </a>

                <!-- User Menu -->
                @if (auth.isAuthenticated()) {
                  <div class="dropdown">
                    <button
                      type="button"
                      class="site-user-btn"
                      data-bs-toggle="dropdown"
                      aria-expanded="false"
                      aria-label="Tài khoản"
                    >
                      <i class="bi bi-person-fill"></i>
                    </button>
                    <ul class="dropdown-menu dropdown-menu-end site-user-menu shadow border-0 mt-2">
                      <li class="px-3 py-2 border-bottom">
                        <div class="fw-semibold text-truncate">{{ auth.currentUser()?.fullName }}</div>
                        <small class="text-muted text-truncate d-block">
                          {{ auth.currentUser()?.email }}
                        </small>
                      </li>
                      @if (auth.isStaffOrAdmin()) {
                        <li>
                          <a class="dropdown-item py-2" routerLink="/admin/dashboard">
                            <i class="bi bi-speedometer2 me-2"></i>Cổng Quản Trị
                          </a>
                        </li>
                      }
                      <li>
                        <a class="dropdown-item py-2" routerLink="/account">
                          <i class="bi bi-person me-2"></i>Hồ sơ cá nhân
                        </a>
                      </li>
                      <li>
                        <a class="dropdown-item py-2" routerLink="/orders">
                          <i class="bi bi-box-seam me-2"></i>Đơn hàng của tôi
                        </a>
                      </li>
                      <li>
                        <a class="dropdown-item py-2" routerLink="/account/security">
                          <i class="bi bi-shield-lock me-2"></i>Đổi mật khẩu
                        </a>
                      </li>
                      <li><hr class="dropdown-divider" /></li>
                      <li>
                        <button type="button" class="dropdown-item text-danger py-2" (click)="logout()">
                          <i class="bi bi-box-arrow-right me-2"></i>Đăng xuất
                        </button>
                      </li>
                    </ul>
                  </div>
                } @else {
                  <a routerLink="/login" class="site-user-btn" title="Đăng nhập">
                    <i class="bi bi-person"></i>
                  </a>
                }
              </div>
            </div>
          </div>
        </nav>
      </header>

      <main class="customer-main-wrapper">
        <router-outlet />
      </main>

      <footer class="site-footer bg-white border-top pt-5 pb-4 mt-auto">
        <div class="container">
          <div class="row g-4 mb-4">
            <div class="col-12 col-md-4">
              <h5 class="fw-bold brand-font">FASHION SHOP</h5>
              <p class="text-muted small">
                Thương hiệu thời trang may đo và ready-to-wear cao cấp mang âm hưởng đương đại và phom dáng chuẩn mực.
              </p>
              <div class="d-flex gap-3 fs-5">
                <a href="#" class="text-dark" aria-label="Facebook"><i class="bi bi-facebook"></i></a>
                <a href="#" class="text-dark" aria-label="Instagram"><i class="bi bi-instagram"></i></a>
                <a href="#" class="text-dark" aria-label="TikTok"><i class="bi bi-tiktok"></i></a>
              </div>
            </div>

            <div class="col-6 col-md-2">
              <h6 class="fw-bold text-uppercase small mb-3">Sản phẩm</h6>
              <ul class="list-unstyled small text-muted d-flex flex-column gap-2">
                <li>
                  <a [routerLink]="['/shop']" [queryParams]="{ gender: 'MALE' }" class="text-muted text-decoration-none">
                    Thời trang Nam
                  </a>
                </li>
                <li>
                  <a [routerLink]="['/shop']" [queryParams]="{ gender: 'FEMALE' }" class="text-muted text-decoration-none">
                    Thời trang Nữ
                  </a>
                </li>
                <li>
                  <a routerLink="/shop" class="text-muted text-decoration-none">Tất cả sản phẩm</a>
                </li>
                <li>
                  <a routerLink="/sale" class="text-muted text-decoration-none">Sale &amp; Ưu đãi</a>
                </li>
              </ul>
            </div>

            <div class="col-6 col-md-3">
              <h6 class="fw-bold text-uppercase small mb-3">Dịch vụ khách hàng</h6>
              <ul class="list-unstyled small text-muted d-flex flex-column gap-2">
                <li><a routerLink="/policy" class="text-muted text-decoration-none">Chính sách đổi trả</a></li>
                <li><a routerLink="/support" class="text-muted text-decoration-none">Hỗ trợ khách hàng</a></li>
                <li><a routerLink="/terms" class="text-muted text-decoration-none">Điều khoản &amp; Bảo mật</a></li>
                <li><a routerLink="/orders" class="text-muted text-decoration-none">Theo dõi đơn hàng</a></li>
              </ul>
            </div>

            <div class="col-12 col-md-3">
              <h6 class="fw-bold text-uppercase small mb-3">Hệ thống Atelier</h6>
              <p class="text-muted small mb-1">
                <i class="bi bi-geo-alt me-1"></i> 12 Nguyễn Văn Bảo, P.4, Gò Vấp, TP.HCM
              </p>
              <p class="text-muted small mb-1"><i class="bi bi-telephone me-1"></i> Hotline: 1900 6868</p>
              <p class="text-muted small mb-1"><i class="bi bi-envelope me-1"></i> Email: atelier&#64;fashionshop.vn</p>
            </div>
          </div>

          <div class="border-top pt-3 d-flex flex-column flex-md-row justify-content-between align-items-center gap-2 small text-muted">
            <span>&copy; 2026 FASHION SHOP STUDIO &amp; ATELIER. All rights reserved.</span>
            <div class="d-flex gap-3">
              <a routerLink="/admin/dashboard" class="text-muted text-decoration-none small">
                <i class="bi bi-shield-lock"></i> Cổng Quản Trị (Admin)
              </a>
              <a routerLink="/terms" class="text-muted text-decoration-none small">Điều khoản</a>
              <a routerLink="/policy" class="text-muted text-decoration-none small">Bảo mật</a>
            </div>
          </div>
        </div>
      </footer>

      <app-chatbot-widget />
    </div>
  `,
})
export class UserLayoutComponent implements OnDestroy {
  readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly searchQuery = signal('');
  readonly suggestions = signal<ProductSearchSuggestionDto[]>([]);
  readonly showDropdown = signal(false);

  private readonly search$ = new Subject<string>();
  private readonly searchSub = this.search$
    .pipe(
      debounceTime(250),
      distinctUntilChanged(),
      switchMap((q) => {
        const trimmed = q.trim();
        if (!trimmed) {
          return of<ProductSearchSuggestionDto[]>([]);
        }
        return this.http
          .get<ProductSearchSuggestionDto[]>(`${API_CONFIG.baseUrl}/products/search`, {
            params: { q: trimmed, limit: '6' },
          })
          .pipe(catchError(() => of<ProductSearchSuggestionDto[]>([])));
      }),
    )
    .subscribe((items) => this.suggestions.set(items));

  onSearchInput(value: string): void {
    this.searchQuery.set(value);
    this.showDropdown.set(true);
    this.search$.next(value);
  }

  submitSearch(): void {
    const q = this.searchQuery().trim();
    this.showDropdown.set(false);
    void this.router.navigate(['/shop'], { queryParams: q ? { keyword: q } : {} });
  }

  closeDropdownDelayed(): void {
    setTimeout(() => this.showDropdown.set(false), 180);
  }

  logout(): void {
    this.auth.logout().subscribe(() => {
      this.toast.info('Bạn đã đăng xuất thành công.');
      void this.router.navigate(['/login']);
    });
  }

  ngOnDestroy(): void {
    this.searchSub.unsubscribe();
    this.search$.complete();
  }
}
