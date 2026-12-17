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
const GMAIL_REGEX =
  /^(?!.*\.\.)[A-Za-z0-9](?:[A-Za-z0-9._%+-]*[A-Za-z0-9])?@[Gg][Mm][Aa][Ii][Ll]\.[Cc][Oo][Mm]$/;
const VN_PHONE_REGEX = /^(\+84|0)[35789]([\s.-]?[0-9]){8}$/;

import { AuthShellComponent, LookbookComponent } from './auth-shell.component';
import { OtpDigitsComponent, OtpDialogDirective } from './otp-digits.component';

@Component({
  selector: 'app-register',
  imports: [
    FormsModule,
    RouterLink,
    AuthShellComponent,
    LookbookComponent,
    OtpDigitsComponent,
    OtpDialogDirective,
  ],
  templateUrl: './register.component.html',
})
export class RegisterComponent implements OnDestroy {
  readonly showPwd = signal(false);
  readonly showConfirm = signal(false);
  get strength() {
    const p = this.form.password;
    if (!p) return { label: 'CHƯA NHẬP', css: 'bg-light text-secondary border' };
    if (p.length < 6) return { label: 'QUÁ NGẮN', css: 'bg-danger' };
    const letter = /[a-zA-Z]/.test(p),
      number = /[0-9]/.test(p),
      special = /[^a-zA-Z0-9]/.test(p);
    if (letter && number && special && p.length >= 8) return { label: 'MẠNH', css: 'bg-success' };
    if (letter && (number || special)) return { label: 'TRUNG BÌNH', css: 'bg-warning text-dark' };
    return { label: 'YẾU', css: 'bg-danger' };
  }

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
    if (this.submitting() || this.otpModalOpen()) return;
    this.generalError.set(null);
    const errs = this.validateLocal();
    this.errors.set(errs);
    const first = Object.keys(errs)[0];
    if (first) {
      document.getElementsByName(first)[0]?.focus();
      return;
    }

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
    if (this.verifying() || this.resending() || !this.otpExpiresIn()) return;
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
    if (this.resendCooldown() || this.resending() || this.verifying()) return;
    this.resending.set(true);
    this.otpError.set(null);
    this.http
      .post<MessageResponse>(`${API_CONFIG.baseUrl}/auth/register/resend-otp`, {
        email: this.pendingEmail(),
      })
      .subscribe({
        next: (res) => {
          this.resending.set(false);
          this.otpCode.set('');
          this.startTimers(300, 60);
          this.toast.success(res.message || 'Đã gửi lại mã OTP mới.');
        },
        error: (err: HttpErrorResponse) => {
          this.resending.set(false);
          this.otpError.set(
            (err.error as ApiErrorResponse)?.message || 'Không thể gửi lại mã OTP.',
          );
        },
      });
  }

  closeOtpModal(): void {
    if (this.resending() || this.verifying()) return;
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
      errs['phoneNumber'] =
        'Số điện thoại Việt Nam không hợp lệ (đầu 03, 05, 07, 08, 09 hoặc +84).';
    }
    if (
      this.form.password.length < 6 ||
      this.form.password.length > 50 ||
      /\s/.test(this.form.password)
    ) {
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
