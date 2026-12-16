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
  imports: [FormsModule, PaginationComponent],
  template: `
    <div class="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
      <div>
        <h1 class="h4 fw-bold mb-1">Quản lý Tài khoản &amp; Phân quyền</h1>
        <small class="text-muted">Chỉ Quản trị viên (ADMIN) mới có quyền truy cập mục này</small>
      </div>
      <button type="button" class="btn btn-dark btn-sm" (click)="modalOpen.set(true)">
        <i class="bi bi-person-plus me-1"></i>Tạo tài khoản mới
      </button>
    </div>

    <div class="custom-card p-3 mb-4">
      <div class="row g-2">
        <div class="col-md-4">
          <input type="search" class="form-control form-control-sm" [(ngModel)]="keyword" (keyup.enter)="load(1)" placeholder="Email hoặc ID..." />
        </div>
        <div class="col-6 col-md-2">
          <select class="form-select form-select-sm" [(ngModel)]="roleFilter" (ngModelChange)="load(1)">
            <option value="">Mọi vai trò</option>
            <option value="ADMIN">ADMIN</option>
            <option value="STAFF">STAFF</option>
            <option value="CUSTOMER">CUSTOMER</option>
          </select>
        </div>
        <div class="col-6 col-md-2">
          <select class="form-select form-select-sm" [(ngModel)]="statusFilter" (ngModelChange)="load(1)">
            <option value="">Mọi trạng thái</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="BANNED">BANNED</option>
          </select>
        </div>
        <div class="col-md-2">
          <button type="button" class="btn btn-dark btn-sm w-100" (click)="load(1)">Lọc</button>
        </div>
      </div>
    </div>

    <div class="custom-card overflow-hidden">
      <div class="table-responsive">
        <table class="table table-hover align-middle small mb-0">
          <thead class="table-light">
            <tr>
              <th>ID</th>
              <th>Email / Họ tên</th>
              <th>Vai trò</th>
              <th class="text-center">Trạng thái</th>
              <th class="text-end">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            @for (u of users(); track u.id) {
              <tr>
                <td class="font-monospace">#{{ u.id }}</td>
                <td>
                  <div class="fw-semibold">{{ u.email }}</div>
                  <small class="text-muted">{{ u.fullName || 'Chưa cập nhật' }}</small>
                </td>
                <td>
                  <select
                    class="form-select form-select-sm"
                    style="width: auto"
                    [ngModel]="u.role"
                    [disabled]="isSelf(u)"
                    (ngModelChange)="changeRole(u, $event)"
                  >
                    <option value="CUSTOMER">CUSTOMER</option>
                    <option value="STAFF">STAFF</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </td>
                <td class="text-center">
                  <span class="badge rounded-pill" [class.bg-success-subtle]="u.status === 'ACTIVE'" [class.text-success]="u.status === 'ACTIVE'" [class.bg-danger-subtle]="u.status === 'BANNED'" [class.text-danger]="u.status === 'BANNED'">
                    {{ u.status }}
                  </span>
                </td>
                <td class="text-end">
                  <div class="btn-group btn-group-sm">
                    <button type="button" class="btn btn-outline-warning" [disabled]="isSelf(u)" (click)="toggleStatus(u)">
                      {{ u.status === 'ACTIVE' ? 'Khóa' : 'Mở' }}
                    </button>
                    <button type="button" class="btn btn-outline-secondary" [disabled]="isSelf(u)" (click)="resetPassword(u)">
                      Reset MK
                    </button>
                    <button type="button" class="btn btn-outline-danger" [disabled]="isSelf(u)" (click)="remove(u)">
                      Xóa
                    </button>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <div class="p-3 border-top">
        <app-pagination [page]="page()" [totalPages]="totalPages()" (pageChange)="load($event)" />
      </div>
    </div>

    @if (modalOpen()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content border-0 shadow-lg rounded-4">
            <div class="modal-header border-0 pb-0">
              <h5 class="modal-title fw-bold">Tạo tài khoản mới</h5>
              <button type="button" class="btn-close" (click)="modalOpen.set(false)"></button>
            </div>
            <form (ngSubmit)="createUser()">
              <div class="modal-body small">
                <div class="mb-2">
                  <label class="form-label fw-semibold">Email</label>
                  <input type="email" name="email" class="form-control form-control-sm" [(ngModel)]="form.email" required />
                </div>
                <div class="mb-2">
                  <label class="form-label fw-semibold">Mật khẩu</label>
                  <input type="password" name="password" class="form-control form-control-sm" [(ngModel)]="form.password" required />
                </div>
                <div class="row g-2 mb-2">
                  <div class="col-6">
                    <label class="form-label fw-semibold">Vai trò</label>
                    <select name="role" class="form-select form-select-sm" [(ngModel)]="form.role">
                      <option value="STAFF">STAFF</option>
                      <option value="ADMIN">ADMIN</option>
                      <option value="CUSTOMER">CUSTOMER</option>
                    </select>
                  </div>
                  <div class="col-6">
                    <label class="form-label fw-semibold">Trạng thái</label>
                    <select name="status" class="form-select form-select-sm" [(ngModel)]="form.status">
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="BANNED">BANNED</option>
                    </select>
                  </div>
                </div>
                <div class="form-check">
                  <input id="emailVerified" type="checkbox" name="emailVerified" class="form-check-input" [(ngModel)]="form.emailVerified" />
                  <label for="emailVerified" class="form-check-label">Đã xác thực Email</label>
                </div>
              </div>
              <div class="modal-footer border-0 pt-0">
                <button type="button" class="btn btn-outline-secondary btn-sm" (click)="modalOpen.set(false)">Hủy</button>
                <button type="submit" class="btn btn-dark btn-sm">Tạo tài khoản</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    }
  `,
})
export class AdminUsersComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);

  readonly users = signal<AdminUserDto[]>([]);
  readonly page = signal(1);
  readonly totalPages = signal(1);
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
    this.admin.getUsers({ page: p, pageSize: 10, keyword: this.keyword, role: this.roleFilter, status: this.statusFilter }).subscribe({
      next: (res) => {
        this.users.set(res.paged.items);
        this.page.set(res.paged.page);
        this.totalPages.set(res.paged.totalPages);
      },
      error: () => this.toast.error('Không thể tải danh sách tài khoản.'),
    });
  }

  createUser(): void {
    this.admin.createUser(this.form).subscribe({
      next: () => {
        this.modalOpen.set(false);
        this.form = { email: '', password: '', role: 'STAFF', status: 'ACTIVE', emailVerified: true };
        this.toast.success('Đã tạo tài khoản mới.');
        this.load(1);
      },
      error: (err: HttpErrorResponse) => this.toast.error((err.error as ApiErrorResponse)?.message || 'Tạo tài khoản thất bại.'),
    });
  }

  changeRole(u: AdminUserDto, role: Role): void {
    this.admin.updateUserRole(u.id, role).subscribe({
      next: () => {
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
      error: (err: HttpErrorResponse) => this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể đổi trạng thái.'),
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
      next: (res) => this.toast.success(res.message || `Đã reset mật khẩu thành ${res.defaultPassword}`),
      error: (err: HttpErrorResponse) => this.toast.error((err.error as ApiErrorResponse)?.message || 'Reset mật khẩu thất bại.'),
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
      error: (err: HttpErrorResponse) => this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể xóa tài khoản.'),
    });
  }
}
