import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiErrorResponse } from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-account',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="mb-4">
      <h1 class="h4 fw-bold mb-1">Tài khoản Quản trị</h1>
      <small class="text-muted">Cập nhật thông tin cá nhân và đổi mật khẩu quản trị</small>
    </div>

    <div class="row g-4">
      <div class="col-lg-6">
        <div class="custom-card p-4">
          <h2 class="h6 fw-bold mb-3">Hồ sơ quản trị viên</h2>
          <form (ngSubmit)="saveProfile()">
            <div class="mb-3">
              <label class="form-label small fw-semibold">Email</label>
              <input type="email" class="form-control bg-light" [value]="email()" disabled />
            </div>
            <div class="mb-3">
              <label class="form-label small fw-semibold">Họ và tên</label>
              <input type="text" name="fullName" class="form-control" [(ngModel)]="profileForm.fullName" required />
            </div>
            <div class="mb-3">
              <label class="form-label small fw-semibold">Số điện thoại (tùy chọn)</label>
              <input type="tel" name="phoneNumber" class="form-control" [(ngModel)]="profileForm.phoneNumber" />
            </div>
            <div class="mb-3">
              <label class="form-label small fw-semibold">Ngày sinh (tùy chọn)</label>
              <input type="date" name="birthDate" class="form-control" [(ngModel)]="profileForm.birthDate" />
            </div>
            <button type="submit" class="btn btn-dark btn-sm">Lưu hồ sơ</button>
          </form>
        </div>
      </div>

      <div class="col-lg-6">
        <div class="custom-card p-4">
          <h2 class="h6 fw-bold mb-3">Đổi mật khẩu</h2>
          <form (ngSubmit)="changePwd()">
            <div class="mb-3">
              <label class="form-label small fw-semibold">Mật khẩu hiện tại</label>
              <input type="password" name="currentPassword" class="form-control" [(ngModel)]="pwdForm.currentPassword" required />
            </div>
            <div class="mb-3">
              <label class="form-label small fw-semibold">Mật khẩu mới (≥ 6 ký tự)</label>
              <input type="password" name="newPassword" class="form-control" [(ngModel)]="pwdForm.newPassword" required />
            </div>
            <div class="mb-3">
              <label class="form-label small fw-semibold">Xác nhận mật khẩu mới</label>
              <input type="password" name="confirmPassword" class="form-control" [(ngModel)]="pwdForm.confirmPassword" required />
            </div>
            <button type="submit" class="btn btn-dark btn-sm">Cập nhật mật khẩu</button>
          </form>
        </div>
      </div>
    </div>
  `,
})
export class AdminAccountComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);

  readonly email = signal('');
  profileForm = { fullName: '', phoneNumber: '', birthDate: '' };
  pwdForm = { currentPassword: '', newPassword: '', confirmPassword: '' };

  ngOnInit(): void {
    this.admin.getAdminAccount().subscribe({
      next: (res) => {
        this.email.set(res.email || '');
        this.profileForm = {
          fullName: res.fullName || '',
          phoneNumber: res.phoneNumber || '',
          birthDate: res.birthDate || '',
        };
      },
      error: () => this.toast.error('Không thể tải hồ sơ quản trị.'),
    });
  }

  saveProfile(): void {
    this.admin.updateAdminProfile(this.profileForm).subscribe({
      next: () => this.toast.success('Đã cập nhật hồ sơ quản trị.'),
      error: (err: HttpErrorResponse) => this.toast.error((err.error as ApiErrorResponse)?.message || 'Cập nhật thất bại.'),
    });
  }

  changePwd(): void {
    this.admin.changeAdminPassword(this.pwdForm).subscribe({
      next: () => {
        this.pwdForm = { currentPassword: '', newPassword: '', confirmPassword: '' };
        this.toast.success('Đã đổi mật khẩu thành công.');
      },
      error: (err: HttpErrorResponse) => this.toast.error((err.error as ApiErrorResponse)?.message || 'Đổi mật khẩu thất bại.'),
    });
  }
}
