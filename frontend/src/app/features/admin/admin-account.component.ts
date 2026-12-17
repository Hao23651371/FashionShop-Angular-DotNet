import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { ApiErrorResponse } from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-account',
  standalone: true,
  imports: [DatePipe, FormsModule],
  template: `
    <div class="dashboard-page">
      <div class="dashboard-topbar">
        <div class="dashboard-breadcrumb">HỆ THỐNG &gt; <span>HỒ SƠ QUẢN TRỊ VIÊN</span></div>
        <h1 class="dashboard-title">Tài khoản Quản trị</h1>
        <p class="dashboard-subtitle">
          Quản lý thông tin định danh cá nhân và thiết lập bảo mật tài khoản nội bộ.
        </p>
      </div>

      <!-- Identity Banner -->
      <div
        class="atelier-card mb-4 d-flex flex-wrap align-items-center justify-content-between gap-3"
      >
        <div class="d-flex align-items-center gap-3">
          <div
            class="admin-avatar-circle d-flex align-items-center justify-content-center text-white fw-bold"
            style="width: 56px; height: 56px; font-size: 1.5rem"
          >
            <i class="bi bi-person-fill"></i>
          </div>
          <div>
            <div class="d-flex align-items-center gap-2 flex-wrap">
              <h2 class="h5 fw-bold mb-0">
                {{ profileForm.fullName || email() || 'Quản trị viên' }}
              </h2>
              <span
                class="badge"
                [class.bg-primary]="auth.isAdmin()"
                [class.bg-purple]="!auth.isAdmin()"
              >
                {{ auth.isAdmin() ? 'ADMIN' : 'STAFF' }}
              </span>
              <span class="badge bg-success-subtle text-success border border-success-subtle">
                <i class="bi bi-circle-fill me-1" style="font-size: 0.45rem"></i
                >{{ status() === 'ACTIVE' ? 'Đang hoạt động' : status() }}
              </span>
            </div>
            <div class="small text-muted mt-1">
              {{ email() }}
              <div class="small text-muted mt-2">
                Đăng nhập gần nhất
                {{ (lastLogin() | date: 'dd/MM/yyyy HH:mm') || 'Chưa có dữ liệu' }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 2-Column Forms -->
      <div class="row g-4">
        <div class="col-lg-6">
          <div class="atelier-card">
            <div class="d-flex align-items-center gap-2 mb-3 pb-2 border-bottom">
              <div class="kpi-icon-badge kpi-icon-purple"><i class="bi bi-person-vcard"></i></div>
              <div>
                <h2 class="h6 fw-bold mb-0">Thông tin tài khoản</h2>
                <small class="text-muted">Cập nhật họ tên, số điện thoại và ngày sinh</small>
              </div>
            </div>

            <form (ngSubmit)="saveProfile()">
              <div class="mb-3">
                <label class="form-label small fw-semibold">Email đăng nhập</label>
                <input type="email" class="form-control bg-light" [value]="email()" disabled />
              </div>
              <div class="mb-3">
                <label class="form-label small fw-semibold"
                  >Họ và tên <span class="text-danger">*</span></label
                >
                <input
                  type="text"
                  name="fullName"
                  class="form-control"
                  [(ngModel)]="profileForm.fullName"
                  required
                />
              </div>
              <div class="row g-3 mb-4">
                <div class="col-md-6">
                  <label class="form-label small fw-semibold">Số điện thoại</label>
                  <input
                    type="tel"
                    name="phoneNumber"
                    class="form-control"
                    [(ngModel)]="profileForm.phoneNumber"
                    placeholder="0901234567"
                  />
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold">Ngày sinh</label>
                  <input
                    type="date"
                    name="birthDate"
                    class="form-control"
                    [(ngModel)]="profileForm.birthDate"
                  />
                </div>
              </div>
              <button type="submit" class="btn btn-export-purple">
                <i class="bi bi-check2-circle"></i> Lưu thông tin hồ sơ
              </button>
            </form>
          </div>
        </div>

        <div class="col-lg-6">
          <div class="atelier-card">
            <div class="d-flex align-items-center gap-2 mb-3 pb-2 border-bottom">
              <div class="kpi-icon-badge kpi-icon-cyan"><i class="bi bi-shield-lock"></i></div>
              <div>
                <h2 class="h6 fw-bold mb-0">Bảo mật &amp; Đổi mật khẩu</h2>
                <small class="text-muted"
                  >Nên thay đổi mật khẩu định kỳ để bảo vệ cổng quản trị</small
                >
              </div>
            </div>

            <form (ngSubmit)="changePwd()">
              <div class="mb-3">
                <label class="form-label small fw-semibold"
                  >Mật khẩu hiện tại <span class="text-danger">*</span></label
                >
                <input
                  type="password"
                  name="currentPassword"
                  class="form-control"
                  [(ngModel)]="pwdForm.currentPassword"
                  required
                />
              </div>
              <div class="mb-3">
                <label class="form-label small fw-semibold"
                  >Mật khẩu mới (tối thiểu 6 ký tự) <span class="text-danger">*</span></label
                >
                <input
                  type="password"
                  name="newPassword"
                  class="form-control"
                  [(ngModel)]="pwdForm.newPassword"
                  required
                />
              </div>
              <div class="mb-4">
                <label class="form-label small fw-semibold"
                  >Xác nhận mật khẩu mới <span class="text-danger">*</span></label
                >
                <input
                  type="password"
                  name="confirmPassword"
                  class="form-control"
                  [(ngModel)]="pwdForm.confirmPassword"
                  required
                />
              </div>
              <button type="submit" class="btn btn-dark px-4 py-2 small fw-semibold rounded-3">
                <i class="bi bi-key me-1"></i> Cập nhật mật khẩu
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class AdminAccountComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);

  readonly lastLogin = signal<string | null>(null);
  readonly status = signal('');
  readonly email = signal('');
  profileForm = { fullName: '', phoneNumber: '', birthDate: '' };
  pwdForm = { currentPassword: '', newPassword: '', confirmPassword: '' };

  ngOnInit(): void {
    this.admin.getAdminAccount().subscribe({
      next: (res) => {
        this.lastLogin.set(res.lastLoginAt);
        this.status.set(res.status);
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
    this.admin
      .updateAdminProfile({
        ...this.profileForm,
        birthDate: this.profileForm.birthDate || undefined,
      })
      .subscribe({
        next: () => {
          this.auth.fetchMe().subscribe();
          this.toast.success('Đã cập nhật hồ sơ quản trị.');
        },
        error: (err: HttpErrorResponse) =>
          this.toast.error((err.error as ApiErrorResponse)?.message || 'Cập nhật thất bại.'),
      });
  }

  changePwd(): void {
    this.admin.changeAdminPassword(this.pwdForm).subscribe({
      next: () => {
        this.pwdForm = { currentPassword: '', newPassword: '', confirmPassword: '' };
        this.toast.success('Đã đổi mật khẩu thành công.');
      },
      error: (err: HttpErrorResponse) =>
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Đổi mật khẩu thất bại.'),
    });
  }
}
