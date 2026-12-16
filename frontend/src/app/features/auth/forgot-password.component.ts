import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { API_CONFIG } from '../../core/config/api.config';
import {
  ApiErrorResponse,
  ForgotPasswordSendOtpResponse,
  MessageResponse,
} from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';

const COMMON_GMAIL_TYPOS = new Set([
  'gmai.com', 'gmial.com', 'gmal.com', 'gamil.com', 'gnail.com',
  'gmail.con', 'gmail.co', 'gmail.cm', 'gmail.om', 'gmail.vn', 'gmaill.com',
]);

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="min-vh-100 d-flex align-items-center justify-content-center bg-light py-4 px-3">
      <div class="card border-0 shadow-lg rounded-4 p-4 p-md-5 bg-white" style="max-width: 480px; width: 100%">
        <div class="d-flex justify-content-between align-items-center mb-4">
          <div>
            <h1 class="h3 fw-bold brand-font mb-1">Quên mật khẩu</h1>
            <p class="text-muted small mb-0">Khôi phục tài khoản qua mã OTP 6 số</p>
          </div>
          <a routerLink="/login" class="btn btn-outline-secondary btn-sm rounded-pill">Đăng nhập</a>
        </div>

        @if (errorMsg()) {
          <div class="alert alert-danger small py-2">{{ errorMsg() }}</div>
        }

        <!-- Step 1: Credential -->
        @if (step() === 1) {
          <form (ngSubmit)="sendOtp()">
            <div class="mb-3">
              <label class="form-label fw-semibold small">Email hoặc Số điện thoại đã đăng ký</label>
              <input
                type="text"
                name="credential"
                class="form-control"
                [ngModel]="credential()"
                (ngModelChange)="credential.set($event)"
                placeholder="email@domain.com hoặc 0912000001"
                required
              />
            </div>
            <button type="submit" class="btn btn-dark-custom w-100" [disabled]="loading()">
              @if (loading()) {
                <span class="spinner-border spinner-border-sm me-2"></span>Đang gửi OTP...
              } @else {
                Gửi mã OTP
              }
            </button>
          </form>
        }

        <!-- Step 2: Verify OTP -->
        @if (step() === 2) {
          <p class="small text-muted">
            Nhập mã OTP 6 số đã gửi tới <strong>{{ maskedCredential() }}</strong>.
            Còn lại: <strong class="text-danger">{{ formatSeconds(otpExpiresIn()) }}</strong>.
          </p>
          <form (ngSubmit)="verifyOtp()">
            <input
              type="text"
              name="otp"
              maxlength="6"
              inputmode="numeric"
              class="form-control form-control-lg text-center fw-bold mb-3"
              [ngModel]="otp()"
              (ngModelChange)="otp.set($event)"
              placeholder="Nhập 6 chữ số OTP"
            />
            <button type="submit" class="btn btn-dark-custom w-100 mb-2" [disabled]="loading()">
              Xác nhận OTP
            </button>
          </form>
          <div class="text-center">
            <button
              type="button"
              class="btn btn-link btn-sm text-decoration-none"
              [disabled]="resendCooldown() > 0 || loading()"
              (click)="resendOtp()"
            >
              @if (resendCooldown() > 0) {
                Gửi lại sau {{ resendCooldown() }}s
              } @else {
                Gửi lại mã OTP
              }
            </button>
          </div>
        }

        <!-- Step 3: Reset Password (>= 8 chars) -->
        @if (step() === 3) {
          <form (ngSubmit)="resetPassword()">
            <div class="mb-3">
              <label class="form-label fw-semibold small">Mật khẩu mới (tối thiểu 8 ký tự)</label>
              <div class="input-group">
                <input
                  [type]="showPwd() ? 'text' : 'password'"
                  name="newPassword"
                  class="form-control"
                  [ngModel]="newPassword()"
                  (ngModelChange)="newPassword.set($event)"
                  placeholder="Ít nhất 8 ký tự"
                />
                <button type="button" class="btn btn-outline-secondary" (click)="showPwd.set(!showPwd())">
                  <i class="bi" [class.bi-eye]="!showPwd()" [class.bi-eye-slash]="showPwd()"></i>
                </button>
              </div>
              <div class="mt-2 small d-flex justify-content-between">
                <span class="text-muted">Độ mạnh mật khẩu:</span>
                <span class="fw-semibold" [class]="strength().colorClass">{{ strength().label }}</span>
              </div>
            </div>

            <div class="mb-3">
              <label class="form-label fw-semibold small">Xác nhận mật khẩu mới</label>
              <input
                [type]="showPwd() ? 'text' : 'password'"
                name="confirmPassword"
                class="form-control"
                [ngModel]="confirmPassword()"
                (ngModelChange)="confirmPassword.set($event)"
                placeholder="Nhập lại mật khẩu mới"
              />
            </div>

            <button type="submit" class="btn btn-dark-custom w-100" [disabled]="loading()">
              Đặt lại mật khẩu
            </button>
          </form>
        }

        <!-- Step 4: Done -->
        @if (step() === 4) {
          <div class="text-center py-3">
            <i class="bi bi-check-circle-fill text-success display-4 mb-3 d-block"></i>
            <h5 class="fw-bold mb-2">Đặt lại mật khẩu thành công!</h5>
            <p class="small text-muted mb-4">Bạn có thể đăng nhập lại bằng mật khẩu mới ngay bây giờ.</p>
            <a routerLink="/login" class="btn btn-dark-custom w-100">Đi tới trang Đăng nhập</a>
          </div>
        }
      </div>
    </div>
  `,
})
export class ForgotPasswordComponent implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);

  readonly step = signal<1 | 2 | 3 | 4>(1);
  readonly credential = signal('');
  readonly email = signal('');
  readonly maskedCredential = signal('');
  readonly otp = signal('');
  readonly newPassword = signal('');
  readonly confirmPassword = signal('');
  readonly showPwd = signal(false);
  readonly loading = signal(false);
  readonly errorMsg = signal<string | null>(null);
  readonly otpExpiresIn = signal(300);
  readonly resendCooldown = signal(0);

  private timer: ReturnType<typeof setInterval> | null = null;

  readonly strength = computed(() => {
    const p = this.newPassword();
    let score = 0;
    if (p.length >= 8) score++;
    if (/[a-z]/.test(p) && /[A-Z]/.test(p)) score++;
    if (/[0-9]/.test(p)) score++;
    if (/[^A-Za-z0-9]/.test(p)) score++;
    if (score <= 1) return { label: 'YẾU', colorClass: 'text-danger' };
    if (score === 2) return { label: 'TRUNG BÌNH', colorClass: 'text-warning' };
    if (score === 3) return { label: 'MẠNH', colorClass: 'text-info' };
    return { label: 'RẤT MẠNH', colorClass: 'text-success' };
  });

  sendOtp(): void {
    this.errorMsg.set(null);
    const cred = this.credential().trim();
    if (!cred) {
      this.errorMsg.set('Vui lòng nhập email hoặc số điện thoại.');
      return;
    }
    if (cred.includes('@')) {
      const domain = cred.split('@')[1]?.toLowerCase() ?? '';
      if (COMMON_GMAIL_TYPOS.has(domain)) {
        this.errorMsg.set(`Tên miền "${domain}" có vẻ bị gõ nhầm. Ý bạn là @gmail.com?`);
        return;
      }
    }

    this.loading.set(true);
    this.http
      .post<ForgotPasswordSendOtpResponse>(`${API_CONFIG.baseUrl}/auth/forgot-password/send-otp`, {
        credential: cred,
      })
      .subscribe({
        next: (res) => {
          this.loading.set(false);
          this.email.set(res.email);
          this.maskedCredential.set(res.maskedCredential || res.email);
          this.step.set(2);
          this.startTimer();
          this.toast.success(res.message || 'Đã gửi mã OTP đặt lại mật khẩu.');
        },
        error: (err: HttpErrorResponse) => {
          this.loading.set(false);
          this.errorMsg.set((err.error as ApiErrorResponse)?.message || 'Không tìm thấy tài khoản.');
        },
      });
  }

  verifyOtp(): void {
    this.errorMsg.set(null);
    if (!/^\d{6}$/.test(this.otp().trim())) {
      this.errorMsg.set('Vui lòng nhập đủ 6 chữ số OTP.');
      return;
    }
    this.loading.set(true);
    this.http
      .post<MessageResponse>(`${API_CONFIG.baseUrl}/auth/forgot-password/verify-otp`, {
        email: this.email(),
        otp: this.otp().trim(),
      })
      .subscribe({
        next: () => {
          this.loading.set(false);
          this.stopTimer();
          this.step.set(3);
        },
        error: (err: HttpErrorResponse) => {
          this.loading.set(false);
          this.errorMsg.set((err.error as ApiErrorResponse)?.message || 'Mã OTP không đúng hoặc đã hết hạn.');
        },
      });
  }

  resendOtp(): void {
    this.loading.set(true);
    this.errorMsg.set(null);
    this.http
      .post<MessageResponse>(`${API_CONFIG.baseUrl}/auth/forgot-password/resend-otp`, {
        email: this.email(),
      })
      .subscribe({
        next: (res) => {
          this.loading.set(false);
          this.startTimer();
          this.toast.success(res.message || 'Đã gửi lại mã OTP.');
        },
        error: (err: HttpErrorResponse) => {
          this.loading.set(false);
          this.errorMsg.set((err.error as ApiErrorResponse)?.message || 'Không thể gửi lại mã.');
        },
      });
  }

  resetPassword(): void {
    this.errorMsg.set(null);
    if (this.newPassword().length < 8) {
      this.errorMsg.set('Mật khẩu mới phải có ít nhất 8 ký tự.');
      return;
    }
    if (this.newPassword() !== this.confirmPassword()) {
      this.errorMsg.set('Mật khẩu xác nhận không khớp.');
      return;
    }

    this.loading.set(true);
    this.http
      .post<MessageResponse>(`${API_CONFIG.baseUrl}/auth/forgot-password/reset`, {
        email: this.email(),
        otp: this.otp().trim(),
        newPassword: this.newPassword(),
        confirmPassword: this.confirmPassword(),
      })
      .subscribe({
        next: () => {
          this.loading.set(false);
          this.step.set(4);
        },
        error: (err: HttpErrorResponse) => {
          this.loading.set(false);
          this.errorMsg.set((err.error as ApiErrorResponse)?.message || 'Không thể đặt lại mật khẩu.');
        },
      });
  }

  formatSeconds(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  private startTimer(): void {
    this.stopTimer();
    this.otpExpiresIn.set(300);
    this.resendCooldown.set(60);
    this.timer = setInterval(() => {
      if (this.otpExpiresIn() > 0) this.otpExpiresIn.update((v) => v - 1);
      if (this.resendCooldown() > 0) this.resendCooldown.update((v) => v - 1);
    }, 1000);
  }

  private stopTimer(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  ngOnDestroy(): void {
    this.stopTimer();
  }
}
