import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { API_CONFIG } from '../../core/config/api.config';
import {
  ApiErrorResponse,
  MessageResponse,
  RegisterSendOtpRequest,
  RegisterSendOtpResponse,
  VerifyOtpResponse,
} from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';

const FULLNAME_REGEX = /^[\p{L}\s.'-]+$/u;
const GMAIL_REGEX = /^(?!.*\.\.)[A-Za-z0-9](?:[A-Za-z0-9._%+-]*[A-Za-z0-9])?@[Gg][Mm][Aa][Ii][Ll]\.[Cc][Oo][Mm]$/;
const VN_PHONE_REGEX = /^(\+84|0)[35789]([\s.-]?[0-9]){8}$/;

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="min-vh-100 d-flex align-items-center justify-content-center bg-light py-4 px-3">
      <div class="card border-0 shadow-lg rounded-4 overflow-hidden" style="max-width: 560px; width: 100%">
        <div class="p-4 p-md-5 bg-white">
          <div class="d-flex justify-content-between align-items-center mb-4">
            <div>
              <h1 class="h3 fw-bold brand-font mb-1">Tạo tài khoản mới</h1>
              <p class="text-muted small mb-0">Xác thực bằng mã OTP 6 số gửi qua Gmail</p>
            </div>
            <a routerLink="/" class="btn btn-outline-secondary btn-sm rounded-pill">
              <i class="bi bi-house"></i>
            </a>
          </div>

          @if (generalError()) {
            <div class="alert alert-danger small py-2">{{ generalError() }}</div>
          }

          <form (ngSubmit)="onSendOtp()" novalidate>
            <div class="mb-3">
              <label class="form-label fw-semibold small">Họ và tên</label>
              <input
                type="text"
                name="fullName"
                class="form-control"
                [class.is-invalid]="!!errors()['fullName']"
                [(ngModel)]="form.fullName"
                placeholder="Nguyễn Văn A"
              />
              @if (errors()['fullName']) {
                <div class="invalid-feedback">{{ errors()['fullName'] }}</div>
              }
            </div>

            <div class="mb-3">
              <label class="form-label fw-semibold small">Email (chỉ hỗ trợ &#64;gmail.com)</label>
              <input
                type="email"
                name="email"
                class="form-control"
                [class.is-invalid]="!!errors()['email']"
                [(ngModel)]="form.email"
                placeholder="ban@gmail.com"
              />
              @if (errors()['email']) {
                <div class="invalid-feedback">{{ errors()['email'] }}</div>
              }
            </div>

            <div class="mb-3">
              <label class="form-label fw-semibold small">Số điện thoại</label>
              <input
                type="tel"
                name="phoneNumber"
                class="form-control"
                [class.is-invalid]="!!errors()['phoneNumber']"
                [(ngModel)]="form.phoneNumber"
                placeholder="0912345678 hoặc +84912345678"
              />
              @if (errors()['phoneNumber']) {
                <div class="invalid-feedback">{{ errors()['phoneNumber'] }}</div>
              }
            </div>

            <div class="row g-3 mb-3">
              <div class="col-md-6">
                <label class="form-label fw-semibold small">Mật khẩu (6–50 ký tự)</label>
                <input
                  type="password"
                  name="password"
                  class="form-control"
                  [class.is-invalid]="!!errors()['password']"
                  [(ngModel)]="form.password"
                  placeholder="Không chứa khoảng trắng"
                />
                @if (errors()['password']) {
                  <div class="invalid-feedback">{{ errors()['password'] }}</div>
                }
              </div>
              <div class="col-md-6">
                <label class="form-label fw-semibold small">Nhập lại mật khẩu</label>
                <input
                  type="password"
                  name="confirmPassword"
                  class="form-control"
                  [class.is-invalid]="!!errors()['confirmPassword']"
                  [(ngModel)]="form.confirmPassword"
                  placeholder="Khớp mật khẩu trên"
                />
                @if (errors()['confirmPassword']) {
                  <div class="invalid-feedback">{{ errors()['confirmPassword'] }}</div>
                }
              </div>
            </div>

            <div class="form-check mb-3">
              <input
                id="termsAccepted"
                type="checkbox"
                name="termsAccepted"
                class="form-check-input"
                [class.is-invalid]="!!errors()['termsAccepted']"
                [(ngModel)]="form.termsAccepted"
              />
              <label class="form-check-label small" for="termsAccepted">
                Tôi đồng ý với <a routerLink="/terms" target="_blank">Điều khoản sử dụng</a> và
                <a routerLink="/policy" target="_blank">Chính sách bảo mật</a>.
              </label>
              @if (errors()['termsAccepted']) {
                <div class="invalid-feedback d-block">{{ errors()['termsAccepted'] }}</div>
              }
            </div>

            <button type="submit" class="btn btn-dark-custom w-100 py-2" [disabled]="submitting()">
              @if (submitting()) {
                <span class="spinner-border spinner-border-sm me-2"></span>Đang gửi mã OTP...
              } @else {
                Gửi mã xác thực OTP
              }
            </button>
          </form>

          <div class="text-center mt-4 small text-muted">
            Đã có tài khoản?
            <a routerLink="/login" class="fw-semibold text-dark text-decoration-none">Đăng nhập</a>
          </div>
        </div>
      </div>
    </div>

    <!-- OTP Modal -->
    @if (otpModalOpen()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content border-0 shadow-lg rounded-4">
            <div class="modal-header border-0 pb-0">
              <h5 class="modal-title fw-bold">Xác thực mã OTP</h5>
              <button type="button" class="btn-close" (click)="closeOtpModal()"></button>
            </div>
            <div class="modal-body">
              <p class="small text-muted mb-3">
                Mã OTP 6 số đã được gửi tới <strong>{{ pendingEmail() }}</strong>.
                Thời hạn còn lại: <strong class="text-danger">{{ formatSeconds(otpExpiresIn()) }}</strong>.
              </p>

              @if (otpError()) {
                <div class="alert alert-danger small py-2">{{ otpError() }}</div>
              }

              <input
                type="text"
                maxlength="6"
                inputmode="numeric"
                class="form-control form-control-lg text-center fw-bold letter-spacing-2 mb-3"
                [ngModel]="otpCode()"
                (ngModelChange)="otpCode.set($event)"
                placeholder="Nhập 6 chữ số OTP"
              />

              <button
                type="button"
                class="btn btn-dark-custom w-100 mb-2"
                [disabled]="verifying()"
                (click)="onVerifyOtp()"
              >
                @if (verifying()) {
                  <span class="spinner-border spinner-border-sm me-2"></span>Đang xác minh...
                } @else {
                  Xác minh &amp; Hoàn tất đăng ký
                }
              </button>

              <div class="text-center small mt-2">
                <button
                  type="button"
                  class="btn btn-link btn-sm text-decoration-none"
                  [disabled]="resendCooldown() > 0 || resending()"
                  (click)="onResendOtp()"
                >
                  @if (resendCooldown() > 0) {
                    Gửi lại mã sau {{ resendCooldown() }}s
                  } @else {
                    Gửi lại mã OTP
                  }
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class RegisterComponent implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  form: RegisterSendOtpRequest = {
    fullName: '',
    email: '',
    phoneNumber: '',
    password: '',
    confirmPassword: '',
    termsAccepted: false,
  };

  readonly errors = signal<Record<string, string>>({});
  readonly generalError = signal<string | null>(null);
  readonly submitting = signal(false);

  readonly otpModalOpen = signal(false);
  readonly pendingEmail = signal('');
  readonly otpCode = signal('');
  readonly otpError = signal<string | null>(null);
  readonly verifying = signal(false);
  readonly resending = signal(false);
  readonly otpExpiresIn = signal(300);
  readonly resendCooldown = signal(0);

  private timerHandle: ReturnType<typeof setInterval> | null = null;

  onSendOtp(): void {
    this.generalError.set(null);
    const errs = this.validateLocal();
    this.errors.set(errs);
    if (Object.keys(errs).length > 0) return;

    this.submitting.set(true);
    this.http
      .post<RegisterSendOtpResponse>(`${API_CONFIG.baseUrl}/auth/register/send-otp`, this.form)
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.pendingEmail.set(res.email);
          this.otpCode.set('');
          this.otpError.set(null);
          this.otpModalOpen.set(true);
          this.startTimers(res.expiresInSeconds || 300, 60);
          this.toast.success(res.message || 'Đã gửi mã OTP đến email của bạn.');
        },
        error: (err: HttpErrorResponse) => {
          this.submitting.set(false);
          const body = err.error as ApiErrorResponse | null;
          if (body?.errors) {
            const mapped: Record<string, string> = {};
            for (const [k, v] of Object.entries(body.errors)) {
              mapped[k] = Array.isArray(v) ? v[0] : String(v);
            }
            this.errors.set(mapped);
          }
          this.generalError.set(body?.message || 'Không thể gửi mã OTP. Vui lòng kiểm tra lại.');
        },
      });
  }

  onVerifyOtp(): void {
    const code = this.otpCode().trim();
    if (!/^\d{6}$/.test(code)) {
      this.otpError.set('Vui lòng nhập đủ 6 chữ số OTP.');
      return;
    }

    this.verifying.set(true);
    this.otpError.set(null);

    this.http
      .post<VerifyOtpResponse>(`${API_CONFIG.baseUrl}/auth/register/verify-otp`, {
        email: this.pendingEmail(),
        otp: code,
      })
      .subscribe({
        next: (res) => {
          this.verifying.set(false);
          this.closeOtpModal();
          this.toast.success(res.message || 'Đăng ký thành công! Bạn có thể đăng nhập ngay.');
          void this.router.navigate(['/login']);
        },
        error: (err: HttpErrorResponse) => {
          this.verifying.set(false);
          const body = err.error as VerifyOtpResponse | ApiErrorResponse | null;
          this.otpError.set(body?.message || 'Mã OTP không chính xác hoặc đã hết hạn.');
        },
      });
  }

  onResendOtp(): void {
    this.resending.set(true);
    this.otpError.set(null);
    this.http
      .post<MessageResponse>(`${API_CONFIG.baseUrl}/auth/register/resend-otp`, {
        email: this.pendingEmail(),
      })
      .subscribe({
        next: (res) => {
          this.resending.set(false);
          this.startTimers(300, 60);
          this.toast.success(res.message || 'Đã gửi lại mã OTP mới.');
        },
        error: (err: HttpErrorResponse) => {
          this.resending.set(false);
          this.otpError.set((err.error as ApiErrorResponse)?.message || 'Không thể gửi lại mã OTP.');
        },
      });
  }

  closeOtpModal(): void {
    this.otpModalOpen.set(false);
    this.stopTimers();
  }

  formatSeconds(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  private validateLocal(): Record<string, string> {
    const errs: Record<string, string> = {};
    const name = this.form.fullName.trim();
    if (name.length < 2 || name.length > 100 || !FULLNAME_REGEX.test(name)) {
      errs['fullName'] = 'Họ tên từ 2–100 ký tự, chỉ gồm chữ cái và khoảng trắng.';
    }
    const email = this.form.email.trim();
    if (!email || email.length > 150 || !GMAIL_REGEX.test(email)) {
      errs['email'] = 'Email phải là địa chỉ @gmail.com hợp lệ (không có hai dấu chấm liền nhau).';
    }
    if (!VN_PHONE_REGEX.test(this.form.phoneNumber.trim())) {
      errs['phoneNumber'] = 'Số điện thoại Việt Nam không hợp lệ (đầu 03, 05, 07, 08, 09 hoặc +84).';
    }
    if (this.form.password.length < 6 || this.form.password.length > 50 || /\s/.test(this.form.password)) {
      errs['password'] = 'Mật khẩu từ 6–50 ký tự và không chứa khoảng trắng.';
    }
    if (this.form.confirmPassword !== this.form.password) {
      errs['confirmPassword'] = 'Mật khẩu nhập lại không khớp.';
    }
    if (!this.form.termsAccepted) {
      errs['termsAccepted'] = 'Bạn cần đồng ý với điều khoản sử dụng.';
    }
    return errs;
  }

  private startTimers(expirySec: number, cooldownSec: number): void {
    this.stopTimers();
    this.otpExpiresIn.set(expirySec);
    this.resendCooldown.set(cooldownSec);
    this.timerHandle = setInterval(() => {
      if (this.otpExpiresIn() > 0) this.otpExpiresIn.update((v) => v - 1);
      if (this.resendCooldown() > 0) this.resendCooldown.update((v) => v - 1);
    }, 1000);
  }

  private stopTimers(): void {
    if (this.timerHandle) {
      clearInterval(this.timerHandle);
      this.timerHandle = null;
    }
  }

  ngOnDestroy(): void {
    this.stopTimers();
  }
}
