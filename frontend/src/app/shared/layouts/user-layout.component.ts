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
      <!-- Header giống 1:1 user-header.html -->
      <header class="site-header sticky-top">
        <nav class="navbar navbar-expand-lg site-navbar">
          <div class="container">
            <!-- Logo -->
            <a class="navbar-brand site-brand d-flex align-items-center gap-2 text-decoration-none" routerLink="/">
              <img src="/images/logo.png" alt="Fashion Shop" class="site-brand-logo" />
              <span class="site-brand-name">FASHION SHOP</span>
            </a>

            <button
              class="navbar-toggler border-0 shadow-none"
              type="button"
              data-bs-toggle="collapse"
              data-bs-target="#mainNav"
              aria-label="Mở menu"
            >
              <span class="navbar-toggler-icon"></span>
            </button>

            <div class="collapse navbar-collapse" id="mainNav">
              <!-- 1. Menu điều hướng (Trang chủ, Sản phẩm, Sale HOT) -->
              <ul class="navbar-nav mx-auto site-nav-links">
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
                  <a class="nav-link" routerLink="/shop" routerLinkActive="active">Sản phẩm</a>
                </li>
                <li class="nav-item">
                  <a
                    class="nav-link d-flex align-items-center gap-2"
                    routerLink="/sale"
                    routerLinkActive="active"
                  >
                    Sale <span class="sale-hot-badge">HOT</span>
                  </a>
                </li>
              </ul>

              <!-- Bên phải: tìm kiếm, yêu thích, giỏ hàng, tài khoản -->
              <div class="d-flex align-items-center gap-3 site-actions">
                <!-- 2. Ô tìm kiếm -->
                <div class="site-search-wrap position-relative">
                  <form class="site-search" (ngSubmit)="submitSearch()">
                    <i class="bi bi-search"></i>
                    <input
                      type="search"
                      name="keyword"
                      [ngModel]="searchQuery()"
                      (ngModelChange)="onSearchInput($event)"
                      (focus)="showDropdown.set(true)"
                      (blur)="closeDropdownDelayed()"
                      placeholder="Tìm kiếm bộ sưu tập..."
                      aria-label="Tìm kiếm"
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
                          <img [src]="item.imageUrl || '/images/logo.png'" [alt]="item.name" />
                          <div class="flex-grow-1 min-w-0">
                            <small class="d-block">{{ item.categoryName }}</small>
                            <div class="search-name text-truncate">{{ item.name }}</div>
                            <div class="search-price text-dark">
                              @if (item.onSale && item.salePrice !== null) {
                                <span class="text-danger me-2">
                                  {{ item.salePrice | number: '1.0-0' }} ₫
                                </span>
                                <span class="text-muted text-decoration-line-through small fw-normal">
                                  {{ item.price | number: '1.0-0' }} ₫
                                </span>
                              } @else {
                                {{ item.price | number: '1.0-0' }} ₫
                              }
                            </div>
                          </div>
                        </a>
                      }
                    </div>
                  }
                </div>

                <!-- 3. Yêu thích -->
                <a routerLink="/wishlist" class="site-icon-btn" aria-label="Yêu thích">
                  <i class="bi bi-heart"></i>
                  @if (auth.wishlistCount() > 0) {
                    <span class="site-badge">{{ auth.wishlistCount() }}</span>
                  }
                </a>

                <!-- 4. Giỏ hàng -->
                <a routerLink="/cart" class="site-icon-btn" aria-label="Giỏ hàng">
                  <i class="bi bi-bag"></i>
                  @if (auth.cartCount() > 0) {
                    <span class="site-badge">{{ auth.cartCount() }}</span>
                  }
                </a>

                <!-- 5. Tài khoản / Đăng nhập & Đăng ký -->
                @if (!auth.isAuthenticated()) {
                  <div class="d-flex align-items-center gap-2">
                    <a
                      routerLink="/login"
                      class="btn btn-dark btn-sm rounded-pill px-3 text-uppercase"
                      style="font-size: 0.72rem; letter-spacing: 0.08em"
                    >
                      Đăng nhập
                    </a>
                    <a
                      routerLink="/register"
                      class="btn btn-outline-dark btn-sm rounded-pill px-3 text-uppercase"
                      style="font-size: 0.72rem; letter-spacing: 0.08em"
                    >
                      Đăng ký
                    </a>
                  </div>
                } @else {
                  <div class="dropdown">
                    <button
                      type="button"
                      class="site-user-btn"
                      data-bs-toggle="dropdown"
                      aria-expanded="false"
                      aria-label="Tài khoản"
                      title="Tài khoản của tôi"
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
                          <i class="bi bi-person me-2"></i>Tài khoản của tôi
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
                }
              </div>
            </div>
          </div>
        </nav>
      </header>

      <main class="customer-main-wrapper">
        <router-outlet />
      </main>

      <!-- Footer giống 1:1 user-footer.html -->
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
                  <a routerLink="/shop" class="text-muted text-decoration-none">Phụ kiện Atelier</a>
                </li>
                <li>
                  <a [routerLink]="['/shop']" [queryParams]="{ onSaleOnly: 'true' }" class="text-muted text-decoration-none">
                    Sale &amp; Ưu đãi
                  </a>
                </li>
              </ul>
            </div>

            <div class="col-6 col-md-3">
              <h6 class="fw-bold text-uppercase small mb-3">Dịch vụ khách hàng</h6>
              <ul class="list-unstyled small text-muted d-flex flex-column gap-2">
                <li><a routerLink="/policy" class="text-muted text-decoration-none">Chính sách đổi trả trong 30 ngày</a></li>
                <li><a routerLink="/support" class="text-muted text-decoration-none">Hướng dẫn chọn kích cỡ</a></li>
                <li><a routerLink="/policy" class="text-muted text-decoration-none">Bảo mật thông tin khách hàng</a></li>
                <li><a routerLink="/orders" class="text-muted text-decoration-none">Theo dõi đơn hàng</a></li>
              </ul>
            </div>

            <div class="col-12 col-md-3">
              <h6 class="fw-bold text-uppercase small mb-3">Hệ thống Atelier</h6>
              <p class="text-muted small mb-1"><i class="bi bi-geo-alt me-1"></i> Flagship Store: 12 Nguyễn Huệ, Q.1, TP.HCM</p>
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
