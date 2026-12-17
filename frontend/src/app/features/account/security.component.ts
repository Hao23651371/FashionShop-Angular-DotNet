import { catchError, of } from 'rxjs';
import { AccountMenuComponent } from './account-menu.component';
import { DatePipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiErrorResponse } from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';
import { AccountService } from './account.service';

@Component({
  selector: 'app-security',
  standalone: true,
  imports: [AccountMenuComponent, DatePipe, FormsModule, RouterLink],
  templateUrl: './security.component.html',
  styleUrl: './account.scss',
})
export class SecurityComponent {
  private readonly accountService = inject(AccountService);
  private readonly toast = inject(ToastService);

  readonly profile = toSignal(this.accountService.getProfile().pipe(catchError(() => of(null))), {
    initialValue: null,
  });
  readonly fields = [
    { name: 'currentPassword', label: 'Mật khẩu hiện tại (Mật khẩu cũ)' },
    { name: 'newPassword', label: 'Mật khẩu mới' },
    { name: 'confirmPassword', label: 'Xác nhận lại mật khẩu mới' },
  ] as const;
  visible = { currentPassword: false, newPassword: false, confirmPassword: false };
  form = { currentPassword: '', newPassword: '', confirmPassword: '' };
  readonly submitting = signal(false);
  readonly errorMsg = signal<string | null>(null);

  onSubmit(): void {
    this.errorMsg.set(null);
    if (this.form.newPassword.length < 6) {
      this.errorMsg.set('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (this.form.newPassword === this.form.currentPassword) {
      this.errorMsg.set('Mật khẩu mới phải khác mật khẩu hiện tại.');
      return;
    }
    if (this.form.newPassword !== this.form.confirmPassword) {
      this.errorMsg.set('Mật khẩu xác nhận không khớp.');
      return;
    }

    if (!this.form.currentPassword || this.submitting()) return;
    this.submitting.set(true);
    this.accountService.changePassword(this.form).subscribe({
      next: (res) => {
        this.submitting.set(false);
        this.visible = { currentPassword: false, newPassword: false, confirmPassword: false };
        this.form = { currentPassword: '', newPassword: '', confirmPassword: '' };
        this.toast.success(res.message || 'Đổi mật khẩu thành công!');
      },
      error: (err: HttpErrorResponse) => {
        this.submitting.set(false);
        this.errorMsg.set((err.error as ApiErrorResponse)?.message || 'Đổi mật khẩu thất bại.');
      },
    });
  }
}
