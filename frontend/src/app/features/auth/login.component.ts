import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, PLATFORM_ID, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { API_CONFIG } from '../../core/config/api.config';
import { ApiErrorResponse, HealthResponse } from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="min-vh-100 d-flex align-items-center justify-content-center bg-light py-4 px-3">
      <div class="card border-0 shadow-lg overflow-hidden rounded-4" style="max-width: 960px; width: 100%">
        <div class="row g-0">
          <!-- Left Visual Panel -->
          <div class="col-lg-5 d-none d-lg-flex flex-column justify-content-between p-4 text-white position-relative"
               style="background: linear-gradient(160deg, #111111 0%, #2a2420 100%)">
            <a routerLink="/" class="d-flex align-items-center gap-2 text-white text-decoration-none">
              <img src="/images/logo.png" alt="FashionShop" style="width: 36px; height: 36px; border-radius: 6px" />
              <span class="brand-font fs-4 fw-semibold">FashionShop</span>
            </a>

            <div class="my-4">
              <span class="badge bg-white text-dark rounded-pill px-3 py-2 mb-3">STUDIO &amp; ATELIER</span>
              <h2 class="brand-font fw-bold mb-3">Phong cách tinh giản, chuẩn mực từng đường may.</h2>
              <p class="text-white-50 small mb-0">
                Đăng nhập để quản lý giỏ hàng, lưu sản phẩm yêu thích, áp dụng voucher ưu đãi và theo dõi đơn hàng của bạn.
              </p>
            </div>

            <div class="small text-white-50">&copy; 2026 FashionShop Atelier</div>
          </div>

          <!-- Right Form Panel -->
          <div class="col-lg-7 bg-white p-4 p-md-5">
            <div class="d-flex justify-content-between align-items-center mb-4">
              <div>
                <h1 class="h3 fw-bold brand-font mb-1">Đăng nhập</h1>
                <p class="text-muted small mb-0">Chào mừng bạn quay lại FashionShop</p>
              </div>
              <a routerLink="/" class="btn btn-outline-secondary btn-sm rounded-pill">
                <i class="bi bi-house me-1"></i>Trang chủ
              </a>
            </div>

            @if (!dbConnected()) {
              <div class="alert alert-danger d-flex gap-2 align-items-start small" role="alert">
                <i class="bi bi-database-exclamation fs-5"></i>
                <div>
                  <strong>Không kết nối được máy chủ / CSDL.</strong>
                  <div>Vui lòng đảm bảo Backend API đang chạy tại <code>http://localhost:5000</code> và PostgreSQL đã sẵn sàng.</div>
                </div>
              </div>
            }

            @if (generalError()) {
              <div class="alert alert-danger small py-2" role="alert">
                <i class="bi bi-exclamation-circle me-1"></i>{{ generalError() }}
              </div>
            }

            <form (ngSubmit)="onSubmit()" novalidate>
              <div class="mb-3">
                <label for="credential" class="form-label fw-semibold small">Email hoặc Số điện thoại</label>
                <input
                  id="credential"
                  name="credential"
                  type="text"
                  class="form-control"
                  [class.is-invalid]="!!fieldError('credential')"
                  [ngModel]="credential()"
                  (ngModelChange)="credential.set($event)"
                  placeholder="khach1@gmail.com hoặc 0912000001"
                  autocomplete="username"
                  required
                />
                @if (fieldError('credential')) {
                  <div class="invalid-feedback">{{ fieldError('credential') }}</div>
                }
              </div>

              <div class="mb-3">
                <div class="d-flex justify-content-between align-items-center mb-1">
                  <label for="password" class="form-label fw-semibold small mb-0">Mật khẩu</label>
                  <a routerLink="/forgot-password" class="small text-decoration-none">Quên mật khẩu?</a>
                </div>
                <div class="input-group">
                  <input
                    id="password"
                    name="password"
                    [type]="showPassword() ? 'text' : 'password'"
                    class="form-control"
                    [class.is-invalid]="!!fieldError('password')"
                    [ngModel]="password()"
                    (ngModelChange)="password.set($event)"
                    placeholder="Nhập mật khẩu"
                    autocomplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    class="btn btn-outline-secondary"
                    (click)="showPassword.set(!showPassword())"
                    aria-label="Hiện/ẩn mật khẩu"
                  >
                    <i class="bi" [class.bi-eye]="!showPassword()" [class.bi-eye-slash]="showPassword()"></i>
                  </button>
                  @if (fieldError('password')) {
                    <div class="invalid-feedback">{{ fieldError('password') }}</div>
                  }
                </div>
              </div>

              <button
                type="submit"
                class="btn btn-dark-custom w-100 py-2 mt-2"
                [disabled]="submitting()"
              >
                @if (submitting()) {
                  <span class="spinner-border spinner-border-sm me-2"></span>Đang đăng nhập...
                } @else {
                  Đăng nhập
                }
              </button>
            </form>

            <div class="d-flex align-items-center my-3 text-muted small">
              <hr class="flex-grow-1" />
              <span class="px-2">hoặc</span>
              <hr class="flex-grow-1" />
            </div>

            <a routerLink="/" class="btn btn-outline-dark w-100 py-2">
              <i class="bi bi-bag me-2"></i>Tiếp tục với tư cách khách
            </a>

            <div class="text-center mt-4 small text-muted">
              Chưa có tài khoản?
              <a routerLink="/register" class="fw-semibold text-dark text-decoration-none">Đăng ký ngay</a>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class LoginComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly credential = signal('');
  readonly password = signal('');
  readonly showPassword = signal(false);
  readonly submitting = signal(false);
  readonly dbConnected = signal(true);
  readonly generalError = signal<string | null>(null);
  readonly fieldErrors = signal<Record<string, string>>({});

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    this.http
      .get<HealthResponse>(`${API_CONFIG.baseUrl}/health`)
      .pipe(catchError(() => of<HealthResponse>({ status: 'DEGRADED', databaseConnected: false, timestamp: '' })))
      .subscribe((res) => this.dbConnected.set(res.databaseConnected));
  }

  fieldError(field: string): string | null {
    return this.fieldErrors()[field] ?? null;
  }

  onSubmit(): void {
    this.generalError.set(null);
    this.fieldErrors.set({});

    const cred = this.credential().trim();
    const pwd = this.password();

    const errs: Record<string, string> = {};
    if (!cred) errs['credential'] = 'Vui lòng nhập email hoặc số điện thoại.';
    if (!pwd) errs['password'] = 'Vui lòng nhập mật khẩu.';
    if (Object.keys(errs).length > 0) {
      this.fieldErrors.set(errs);
      return;
    }

    this.submitting.set(true);
    this.auth.login({ credential: cred, password: pwd }).subscribe({
      next: (res) => {
        this.submitting.set(false);
        this.auth.fetchMe().subscribe();
        this.toast.success(`Chào mừng ${res.fullName || res.email} đăng nhập thành công!`, 3000);

        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        const target =
          res.role === 'ADMIN' || res.role === 'STAFF'
            ? res.redirectPath || '/admin/dashboard'
            : returnUrl || res.redirectPath || '/';

        void this.router.navigateByUrl(target);
      },
      error: (err: HttpErrorResponse) => {
        this.submitting.set(false);
        const body = err.error as ApiErrorResponse | null;
        if (err.status === 503 || err.status === 0) {
          this.dbConnected.set(false);
          this.generalError.set('Không thể kết nối tới máy chủ Backend.');
          return;
        }
        if (body?.code === 'email') {
          this.fieldErrors.set({ credential: body.message || 'Email hoặc SĐT không tồn tại.' });
        } else if (body?.code === 'password') {
          this.fieldErrors.set({ password: body.message || 'Mật khẩu không chính xác.' });
        } else {
          this.generalError.set(body?.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.');
        }
      },
    });
  }
}
