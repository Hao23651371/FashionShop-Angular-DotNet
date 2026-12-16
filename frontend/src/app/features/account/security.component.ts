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
  imports: [FormsModule, RouterLink],
  template: `
    <div class="container py-5" style="max-width: 560px">
      <div class="custom-card p-4 p-md-5">
        <div class="d-flex justify-content-between align-items-center mb-4">
          <div>
            <h1 class="h4 fw-bold brand-font mb-1">Đổi mật khẩu</h1>
            <p class="text-muted small mb-0">Bảo vệ tài khoản FashionShop của bạn</p>
          </div>
          <a routerLink="/account" class="btn btn-outline-secondary btn-sm rounded-pill">Hồ sơ</a>
        </div>

        @if (errorMsg()) {
          <div class="alert alert-danger small py-2">{{ errorMsg() }}</div>
        }

        <form (ngSubmit)="onSubmit()">
          <div class="mb-3">
            <label class="form-label small fw-semibold">Mật khẩu hiện tại</label>
            <input type="password" name="currentPassword" class="form-control" [(ngModel)]="form.currentPassword" required />
          </div>
          <div class="mb-3">
            <label class="form-label small fw-semibold">Mật khẩu mới (tối thiểu 6 ký tự)</label>
            <input type="password" name="newPassword" class="form-control" [(ngModel)]="form.newPassword" required />
          </div>
          <div class="mb-4">
            <label class="form-label small fw-semibold">Xác nhận mật khẩu mới</label>
            <input type="password" name="confirmPassword" class="form-control" [(ngModel)]="form.confirmPassword" required />
          </div>
          <button type="submit" class="btn btn-dark-custom w-100" [disabled]="submitting()">
            @if (submitting()) { Đang cập nhật... } @else { Cập nhật mật khẩu }
          </button>
        </form>
      </div>
    </div>
  `,
})
export class SecurityComponent {
  private readonly accountService = inject(AccountService);
  private readonly toast = inject(ToastService);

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

    this.submitting.set(true);
    this.accountService.changePassword(this.form).subscribe({
      next: (res) => {
        this.submitting.set(false);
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
