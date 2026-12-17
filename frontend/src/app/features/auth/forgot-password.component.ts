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
  'gmai.com',
  'gmial.com',
  'gmal.com',
  'gamil.com',
  'gnail.com',
  'gmail.con',
  'gmail.co',
  'gmail.cm',
  'gmail.om',
  'gmail.vn',
  'gmaill.com',
]);

import { AuthShellComponent } from './auth-shell.component';
import { OtpDigitsComponent, OtpDialogDirective } from './otp-digits.component';

@Component({
  selector: 'app-forgot-password',
  imports: [FormsModule, RouterLink, AuthShellComponent, OtpDigitsComponent, OtpDialogDirective],
  styleUrl: './forgot-password.component.css',
  templateUrl: './forgot-password.component.html',
})
export class ForgotPasswordComponent implements OnDestroy {
  readonly showConfirm = signal(false);
  readonly levels = ['level-weak', 'level-medium', 'level-strong', 'level-very-strong'];
  readonly labels = ['≥ 8 ký tự', 'Chữ hoa & thường', 'Chữ số', 'Ký tự đặc biệt'];
  readonly criteria = computed(() => {
    const p = this.newPassword();
    return [
      p.length >= 8,
      /[a-z]/.test(p) && /[A-Z]/.test(p),
      /[0-9]/.test(p),
      /[^A-Za-z0-9]/.test(p),
    ];
  });
  readonly score = computed(() => this.criteria().filter(Boolean).length);
  closeOtp() {
    if (this.loading()) return;
    this.stopTimer();
    this.otp.set('');
    this.errorMsg.set(null);
    this.step.set(1);
  }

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
    const score = this.score();
    if (score <= 1) return { label: 'YẾU', colorClass: 'text-danger' };
    if (score === 2) return { label: 'TRUNG BÌNH', colorClass: 'text-warning' };
    if (score === 3) return { label: 'MẠNH', colorClass: 'text-info' };
    return { label: 'RẤT MẠNH', colorClass: 'text-success' };
  });

  sendOtp(): void {
    if (this.loading()) return;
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
          this.otp.set('');
          this.startTimer();
          this.toast.success(res.message || 'Đã gửi mã OTP đặt lại mật khẩu.');
        },
        error: (err: HttpErrorResponse) => {
          this.loading.set(false);
          this.errorMsg.set(
            (err.error as ApiErrorResponse)?.message || 'Không tìm thấy tài khoản.',
          );
        },
      });
  }

  verifyOtp(): void {
    if (this.loading() || !this.otpExpiresIn()) return;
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
          this.errorMsg.set(
            (err.error as ApiErrorResponse)?.message || 'Mã OTP không đúng hoặc đã hết hạn.',
          );
        },
      });
  }

  resendOtp(): void {
    if (this.loading() || this.resendCooldown()) return;
    this.loading.set(true);
    this.errorMsg.set(null);
    this.http
      .post<MessageResponse>(`${API_CONFIG.baseUrl}/auth/forgot-password/resend-otp`, {
        email: this.email(),
      })
      .subscribe({
        next: (res) => {
          this.loading.set(false);
          this.otp.set('');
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
    if (this.loading()) return;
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
          this.errorMsg.set(
            (err.error as ApiErrorResponse)?.message || 'Không thể đặt lại mật khẩu.',
          );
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
