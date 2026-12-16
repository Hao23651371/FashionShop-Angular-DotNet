import { isPlatformBrowser } from '@angular/common';
import { HttpBackend, HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, firstValueFrom, map, of, shareReplay, tap } from 'rxjs';
import { API_CONFIG } from '../config/api.config';
import {
  CurrentUserResponse,
  LoginRequest,
  LoginResponse,
  MessageResponse,
  RefreshTokenResponse,
} from '../models/api.models';
import { Role } from '../models/enums';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly platformId = inject(PLATFORM_ID);
  // Dùng HttpBackend trực tiếp để tránh vòng lặp phụ thuộc (circular DI) với authInterceptor
  private readonly rawHttp = new HttpClient(inject(HttpBackend));

  // Access Token chỉ giữ trong RAM (signal), TUYỆT ĐỐI không lưu vào localStorage
  private readonly _accessToken = signal<string | null>(null);
  private readonly _currentUser = signal<CurrentUserResponse | null>(null);
  private readonly _initialized = signal<boolean>(false);

  private initPromise: Promise<void> | null = null;
  private refreshInFlight$: Observable<string | null> | null = null;

  readonly currentUser = this._currentUser.asReadonly();
  readonly initialized = this._initialized.asReadonly();

  readonly isAuthenticated = computed(
    () => Boolean(this._accessToken()) && Boolean(this._currentUser()?.authenticated),
  );
  readonly userRole = computed<Role | null>(() => this._currentUser()?.role ?? null);
  readonly isAdmin = computed(() => this.userRole() === 'ADMIN');
  readonly isStaffOrAdmin = computed(() => {
    const role = this.userRole();
    return role === 'ADMIN' || role === 'STAFF';
  });
  readonly cartCount = computed(() => this._currentUser()?.cartCount ?? 0);
  readonly wishlistCount = computed(() => this._currentUser()?.wishlistCount ?? 0);

  getAccessToken(): string | null {
    return this._accessToken();
  }

  /**
   * Khởi tạo phiên phía trình duyệt (APP_INITIALIZER):
   * - Trên SSR server: bỏ qua, không gọi refresh/me.
   * - Trên trình duyệt: gọi POST /api/v1/auth/token/refresh (cookie HttpOnly) để khôi phục Access Token vào RAM,
   *   sau đó gọi GET /api/v1/auth/me để đồng bộ thông tin user & badge giỏ/yêu thích.
   */
  initializeOnBrowser(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) {
      this._initialized.set(true);
      return Promise.resolve();
    }

    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = (async () => {
      try {
        const token = await firstValueFrom(this.refreshToken());
        if (token) {
          await firstValueFrom(this.fetchMe());
        } else {
          this._currentUser.set({ authenticated: false, cartCount: 0, wishlistCount: 0 });
        }
      } catch {
        this.clearSessionState();
      } finally {
        this._initialized.set(true);
      }
    })();

    return this.initPromise;
  }

  ensureInitialized(): Promise<void> {
    if (this._initialized()) {
      return Promise.resolve();
    }
    return this.initializeOnBrowser();
  }

  login(payload: LoginRequest): Observable<LoginResponse> {
    return this.rawHttp
      .post<LoginResponse>(`${API_CONFIG.baseUrl}/auth/login`, payload, {
        withCredentials: true,
      })
      .pipe(
        tap((res) => {
          this._accessToken.set(res.accessToken);
          this._currentUser.set({
            authenticated: true,
            accountId: res.accountId,
            profileId: res.profileId,
            email: res.email,
            fullName: res.fullName,
            role: res.role,
            cartCount: this._currentUser()?.cartCount ?? 0,
            wishlistCount: this._currentUser()?.wishlistCount ?? 0,
          });
        }),
      );
  }

  /**
   * Single-flight Refresh Token: đọc cookie HttpOnly `fs_refresh_token` ở nhánh /api/v1/auth/token/refresh
   * kèm header chống CSRF `X-Requested-With: XMLHttpRequest`, body rỗng.
   */
  refreshToken(): Observable<string | null> {
    if (!isPlatformBrowser(this.platformId)) {
      return of(null);
    }

    if (this.refreshInFlight$) {
      return this.refreshInFlight$;
    }

    const headers = new HttpHeaders({
      [API_CONFIG.csrfHeaderName]: API_CONFIG.csrfHeaderValue,
    });

    this.refreshInFlight$ = this.rawHttp
      .post<RefreshTokenResponse>(API_CONFIG.tokenRefreshPath, null, {
        headers,
        withCredentials: true,
      })
      .pipe(
        map((res) => {
          this._accessToken.set(res.accessToken);
          return res.accessToken;
        }),
        catchError(() => {
          this.clearSessionState();
          return of(null);
        }),
        finalize(() => {
          this.refreshInFlight$ = null;
        }),
        shareReplay(1),
      );

    return this.refreshInFlight$;
  }

  fetchMe(): Observable<CurrentUserResponse> {
    const token = this._accessToken();
    const headers = token
      ? new HttpHeaders({ Authorization: `Bearer ${token}` })
      : new HttpHeaders();

    return this.rawHttp
      .get<CurrentUserResponse>(`${API_CONFIG.baseUrl}/auth/me`, { headers })
      .pipe(
        tap((me) => this._currentUser.set(me)),
        catchError(() => {
          const guest: CurrentUserResponse = {
            authenticated: false,
            cartCount: 0,
            wishlistCount: 0,
          };
          this._currentUser.set(guest);
          return of(guest);
        }),
      );
  }

  logout(): Observable<MessageResponse> {
    const headers = new HttpHeaders({
      [API_CONFIG.csrfHeaderName]: API_CONFIG.csrfHeaderValue,
    });

    return this.rawHttp
      .post<MessageResponse>(API_CONFIG.tokenLogoutPath, null, {
        headers,
        withCredentials: true,
      })
      .pipe(
        catchError(() => of({ message: 'Đã đăng xuất.' })),
        finalize(() => this.clearSessionState()),
      );
  }

  updateCounts(counts: { cartCount?: number; wishlistCount?: number }): void {
    const current = this._currentUser();
    if (!current) return;
    this._currentUser.set({
      ...current,
      cartCount: counts.cartCount ?? current.cartCount,
      wishlistCount: counts.wishlistCount ?? current.wishlistCount,
    });
  }

  clearSessionState(): void {
    this._accessToken.set(null);
    this._currentUser.set({ authenticated: false, cartCount: 0, wishlistCount: 0 });
  }
}
