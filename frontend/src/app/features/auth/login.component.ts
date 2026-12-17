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

import { AuthShellComponent, LookbookComponent } from './auth-shell.component';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink, AuthShellComponent, LookbookComponent],
  templateUrl: './login.component.html',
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
      .pipe(
        catchError(() =>
          of<HealthResponse>({ status: 'DEGRADED', databaseConnected: false, timestamp: '' }),
        ),
      )
      .subscribe((res) => this.dbConnected.set(res.databaseConnected));
  }

  fieldError(field: string): string | null {
    return this.fieldErrors()[field] ?? null;
  }

  onSubmit(): void {
    if (this.submitting()) return;
    this.generalError.set(null);
    this.fieldErrors.set({});

    const cred = this.credential().trim();
    const pwd = this.password();

    const errs: Record<string, string> = {};
    if (!cred) errs['credential'] = 'Vui lòng nhập email hoặc số điện thoại.';
    if (!pwd) errs['password'] = 'Vui lòng nhập mật khẩu.';
    if (Object.keys(errs).length > 0) {
      this.fieldErrors.set(errs);
      document.getElementById(errs['credential'] ? 'username' : 'password')?.focus();
      return;
    }

    this.submitting.set(true);
    this.auth.login({ credential: cred, password: pwd }).subscribe({
      next: (res) => {
        this.submitting.set(false);
        this.auth.fetchMe().subscribe();
        this.toast.show(
          'Chào mừng bạn đã quay trở lại với Fashion Shop.',
          'login',
          3000,
          'Đăng nhập thành công!',
        );

        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        const target =
          res.role === 'ADMIN' || res.role === 'STAFF'
            ? res.redirectPath || '/admin/dashboard'
            : returnUrl || res.redirectPath || '/';

        void this.router.navigateByUrl(target);
      },
      error: (err: HttpErrorResponse) => {
        this.submitting.set(false);
        this.dbConnected.set(true);
        const body = err.error as ApiErrorResponse | null;
        if (err.status === 503 || err.status === 0) {
          this.dbConnected.set(false);
          this.generalError.set('Không thể kết nối tới máy chủ Backend.');
          return;
        }
        if (err.status === 401) {
          this.password.set('');
          this.fieldErrors.set({ password: 'Email, số điện thoại hoặc mật khẩu không chính xác.' });
          document.getElementById('password')?.focus();
        } else if (body?.code === 'email') {
          this.fieldErrors.set({ credential: body.message || 'Email hoặc SĐT không tồn tại.' });
        } else if (body?.code === 'password') {
          this.fieldErrors.set({ password: body.message || 'Mật khẩu không chính xác.' });
        } else {
          this.generalError.set(
            body?.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.',
          );
        }
      },
    });
  }
}
