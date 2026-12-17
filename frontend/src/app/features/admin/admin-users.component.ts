import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { AdminUserDto, ApiErrorResponse } from '../../core/models/api.models';
import { Role } from '../../core/models/enums';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { PaginationComponent } from '../../shared/components/pagination.component';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [FormsModule, DatePipe, PaginationComponent],
  templateUrl: './admin-users.component.html',
  styleUrl: './admin-users.component.css',
})
export class AdminUsersComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);

  readonly users = signal<AdminUserDto[]>([]);
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly totalItems = signal(0);
  readonly stats = signal({
    totalAccounts: 0,
    activeAccounts: 0,
    bannedAccounts: 0,
    adminAccounts: 0,
    staffAccounts: 0,
    customerAccounts: 0,
  });
  readonly editing = signal<AdminUserDto | null>(null);
  readonly roles: Role[] = ['CUSTOMER', 'STAFF', 'ADMIN'];
  draftRole: Role = 'CUSTOMER';
  editRole(user: AdminUserDto) {
    this.editing.set(user);
    this.draftRole = user.role;
  }

  readonly modalOpen = signal(false);

  keyword = '';
  roleFilter = '';
  statusFilter = '';
  form = { email: '', password: '', role: 'STAFF', status: 'ACTIVE', emailVerified: true };

  ngOnInit(): void {
    this.load(1);
  }

  isSelf(u: AdminUserDto): boolean {
    return u.email.toLowerCase() === (this.auth.currentUser()?.email ?? '').toLowerCase();
  }

  load(p: number): void {
    this.admin
      .getUsers({
        page: p,
        pageSize: 10,
        keyword: this.keyword,
        role: this.roleFilter,
        status: this.statusFilter,
      })
      .subscribe({
        next: (res) => {
          this.users.set(res.paged.items);
          this.page.set(res.paged.page);
          this.totalPages.set(res.paged.totalPages);
          this.totalItems.set(res.paged.totalItems);
          this.stats.set(res.stats);
        },
        error: () => this.toast.error('Không thể tải danh sách tài khoản.'),
      });
  }

  createUser(): void {
    this.admin.createUser(this.form).subscribe({
      next: () => {
        this.modalOpen.set(false);
        this.form = {
          email: '',
          password: '',
          role: 'STAFF',
          status: 'ACTIVE',
          emailVerified: true,
        };
        this.toast.success('Đã tạo tài khoản mới.');
        this.load(1);
      },
      error: (err: HttpErrorResponse) =>
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Tạo tài khoản thất bại.'),
    });
  }

  changeRole(u: AdminUserDto, role: Role): void {
    this.admin.updateUserRole(u.id, role).subscribe({
      next: () => {
        this.editing.set(null);
        this.toast.success(`Đã đổi vai trò ${u.email} thành ${role}.`);
        this.load(this.page());
      },
      error: (err: HttpErrorResponse) => {
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể đổi vai trò.');
        this.load(this.page());
      },
    });
  }

  toggleStatus(u: AdminUserDto): void {
    this.admin.toggleUserStatus(u.id).subscribe({
      next: () => {
        this.toast.success('Đã cập nhật trạng thái tài khoản.');
        this.load(this.page());
      },
      error: (err: HttpErrorResponse) =>
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể đổi trạng thái.'),
    });
  }

  async resetPassword(u: AdminUserDto): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Khôi phục mật khẩu mặc định',
      message: `Reset mật khẩu của ${u.email} về mật khẩu mặc định (FashionShop@123)?`,
      confirmText: 'Reset mật khẩu',
      variant: 'dark',
    });
    if (!ok) return;
    this.admin.resetUserPassword(u.id).subscribe({
      next: (res) =>
        this.toast.success(res.message || `Đã reset mật khẩu thành ${res.defaultPassword}`),
      error: (err: HttpErrorResponse) =>
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Reset mật khẩu thất bại.'),
    });
  }

  async remove(u: AdminUserDto): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Xóa tài khoản',
      message: `Xóa vĩnh viễn tài khoản ${u.email}?`,
      confirmText: 'Xóa',
      variant: 'danger',
    });
    if (!ok) return;
    this.admin.deleteUser(u.id).subscribe({
      next: () => {
        this.toast.success('Đã xóa tài khoản.');
        this.load(this.page());
      },
      error: (err: HttpErrorResponse) =>
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể xóa tài khoản.'),
    });
  }
}
