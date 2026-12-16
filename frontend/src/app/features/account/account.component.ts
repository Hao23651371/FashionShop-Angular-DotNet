import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiErrorResponse } from '../../core/models/api.models';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import {
  AccountProfileResponse,
  AccountService,
  AddressUpsertRequest,
  ShippingAddressDto,
} from './account.service';

@Component({
  selector: 'app-account',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="container py-4 py-md-5">
      <div class="row g-4">
        <!-- Left Sidebar -->
        <div class="col-lg-3">
          <div class="custom-card p-3">
            <div class="d-flex align-items-center gap-3 pb-3 mb-3 border-bottom">
              <div class="site-user-btn flex-shrink-0"><i class="bi bi-person-fill"></i></div>
              <div class="min-w-0">
                <div class="fw-bold text-truncate">{{ profile()?.fullName || 'Khách hàng' }}</div>
                <small class="text-muted text-truncate d-block">{{ profile()?.email }}</small>
              </div>
            </div>
            <div class="nav flex-column nav-pills gap-1">
              <button
                type="button"
                class="nav-link text-start"
                [class.active]="tab() === 'profile'"
                [class.bg-dark]="tab() === 'profile'"
                (click)="tab.set('profile')"
              >
                <i class="bi bi-person me-2"></i>Hồ sơ cá nhân
              </button>
              <button
                type="button"
                class="nav-link text-start"
                [class.active]="tab() === 'address'"
                [class.bg-dark]="tab() === 'address'"
                (click)="tab.set('address')"
              >
                <i class="bi bi-geo-alt me-2"></i>Sổ địa chỉ
              </button>
              <a class="nav-link text-dark" routerLink="/orders">
                <i class="bi bi-box-seam me-2"></i>Đơn hàng của tôi
              </a>
              <a class="nav-link text-dark" routerLink="/wishlist">
                <i class="bi bi-heart me-2"></i>Sản phẩm yêu thích
              </a>
              <a class="nav-link text-dark" routerLink="/account/security">
                <i class="bi bi-shield-lock me-2"></i>Đổi mật khẩu
              </a>
            </div>
          </div>
        </div>

        <!-- Right Content -->
        <div class="col-lg-9">
          @if (loading()) {
            <div class="custom-card p-5 text-center text-muted">
              <div class="spinner-border spinner-border-sm me-2"></div>Đang tải hồ sơ...
            </div>
          } @else if (profile(); as p) {
            <!-- KPI Strip -->
            <div class="row g-3 mb-4">
              <div class="col-4">
                <div class="custom-card p-3 text-center">
                  <div class="h4 fw-bold mb-0">{{ p.orderCount }}</div>
                  <small class="text-muted">Tổng đơn hàng</small>
                </div>
              </div>
              <div class="col-4">
                <div class="custom-card p-3 text-center">
                  <div class="h4 fw-bold text-primary mb-0">{{ p.processingCount }}</div>
                  <small class="text-muted">Đang xử lý</small>
                </div>
              </div>
              <div class="col-4">
                <div class="custom-card p-3 text-center">
                  <div class="h4 fw-bold text-danger mb-0">{{ p.wishlistCount }}</div>
                  <small class="text-muted">Yêu thích</small>
                </div>
              </div>
            </div>

            <!-- Profile Tab -->
            @if (tab() === 'profile') {
              <div class="custom-card p-4">
                <div class="d-flex justify-content-between align-items-center mb-4">
                  <h2 class="h5 fw-bold mb-0">Thông tin cá nhân</h2>
                </div>
                <form (ngSubmit)="saveProfile()">
                  <div class="row g-3">
                    <div class="col-md-6">
                      <label class="form-label small fw-semibold">Họ và tên</label>
                      <input type="text" name="fullName" class="form-control" [(ngModel)]="profileForm.fullName" required />
                    </div>
                    <div class="col-md-6">
                      <label class="form-label small fw-semibold">Email</label>
                      <input type="email" class="form-control bg-light" [value]="p.email" disabled />
                    </div>
                    <div class="col-md-6">
                      <label class="form-label small fw-semibold">Số điện thoại (VN)</label>
                      <input type="tel" name="phone" class="form-control" [(ngModel)]="profileForm.phone" required />
                    </div>
                    <div class="col-md-6">
                      <label class="form-label small fw-semibold">Ngày sinh (từ 15 tuổi)</label>
                      <input type="date" name="birthDate" class="form-control" [(ngModel)]="profileForm.birthDate" required />
                    </div>
                  </div>
                  <div class="mt-4">
                    <button type="submit" class="btn btn-dark-custom" [disabled]="savingProfile()">
                      @if (savingProfile()) { Đang lưu... } @else { Lưu thay đổi }
                    </button>
                  </div>
                </form>
              </div>
            }

            <!-- Address Book Tab -->
            @if (tab() === 'address') {
              <div class="custom-card p-4">
                <div class="d-flex justify-content-between align-items-center mb-4">
                  <h2 class="h5 fw-bold mb-0">Sổ địa chỉ giao hàng</h2>
                  <button type="button" class="btn btn-dark-custom btn-sm" (click)="openAddAddress()">
                    <i class="bi bi-plus-lg me-1"></i>Thêm địa chỉ mới
                  </button>
                </div>

                @if (p.addresses.length === 0) {
                  <p class="text-muted text-center py-4 mb-0">Bạn chưa có địa chỉ giao hàng nào.</p>
                } @else {
                  <div class="d-flex flex-column gap-3">
                    @for (addr of p.addresses; track addr.id) {
                      <div class="border rounded-3 p-3 d-flex justify-content-between align-items-start gap-3">
                        <div>
                          <div class="fw-semibold">
                            {{ addr.recipientName }}
                            <span class="text-muted fw-normal ms-2">{{ addr.recipientPhone }}</span>
                            @if (addr.defaultAddress) {
                              <span class="badge bg-dark ms-2">Mặc định</span>
                            }
                          </div>
                          <div class="small text-muted mt-1">{{ addr.address }}</div>
                        </div>
                        <div class="d-flex gap-2 flex-shrink-0">
                          @if (!addr.defaultAddress) {
                            <button type="button" class="btn btn-outline-dark btn-sm" (click)="setDefault(addr.id)">
                              Đặt mặc định
                            </button>
                          }
                          <button type="button" class="btn btn-outline-secondary btn-sm" (click)="openEditAddress(addr)">
                            <i class="bi bi-pencil"></i>
                          </button>
                          <button type="button" class="btn btn-outline-danger btn-sm" (click)="deleteAddress(addr.id)">
                            <i class="bi bi-trash"></i>
                          </button>
                        </div>
                      </div>
                    }
                  </div>
                }
              </div>
            }
          }
        </div>
      </div>
    </div>

    <!-- Address Modal -->
    @if (addrModalOpen()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content border-0 shadow-lg rounded-4">
            <div class="modal-header border-0 pb-0">
              <h5 class="modal-title fw-bold">{{ editingAddrId() ? 'Sửa địa chỉ' : 'Thêm địa chỉ mới' }}</h5>
              <button type="button" class="btn-close" (click)="addrModalOpen.set(false)"></button>
            </div>
            <form (ngSubmit)="saveAddress()">
              <div class="modal-body">
                <div class="mb-3">
                  <label class="form-label small fw-semibold">Tên người nhận (trống = lấy từ hồ sơ)</label>
                  <input type="text" name="recipientName" class="form-control" [(ngModel)]="addrForm.recipientName" />
                </div>
                <div class="mb-3">
                  <label class="form-label small fw-semibold">SĐT người nhận (trống = lấy từ hồ sơ)</label>
                  <input type="tel" name="recipientPhone" class="form-control" [(ngModel)]="addrForm.recipientPhone" />
                </div>
                <div class="mb-3">
                  <label class="form-label small fw-semibold">Địa chỉ chi tiết (Tỉnh/Quận/Số nhà)</label>
                  <textarea
                    name="address"
                    rows="2"
                    class="form-control"
                    maxlength="255"
                    [(ngModel)]="addrForm.address"
                    required
                  ></textarea>
                </div>
                <div class="form-check">
                  <input id="addrDefault" type="checkbox" name="defaultAddress" class="form-check-input" [(ngModel)]="addrForm.defaultAddress" />
                  <label for="addrDefault" class="form-check-label small">Đặt làm địa chỉ mặc định</label>
                </div>
              </div>
              <div class="modal-footer border-0 pt-0">
                <button type="button" class="btn btn-outline-secondary btn-sm" (click)="addrModalOpen.set(false)">Hủy</button>
                <button type="submit" class="btn btn-dark-custom btn-sm">Lưu địa chỉ</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    }
  `,
})
export class AccountComponent implements OnInit {
  private readonly accountService = inject(AccountService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);

  readonly tab = signal<'profile' | 'address'>('profile');
  readonly loading = signal(true);
  readonly savingProfile = signal(false);
  readonly profile = signal<AccountProfileResponse | null>(null);

  profileForm = { fullName: '', phone: '', birthDate: '' };

  readonly addrModalOpen = signal(false);
  readonly editingAddrId = signal<number | null>(null);
  addrForm: AddressUpsertRequest = { recipientName: '', recipientPhone: '', address: '', defaultAddress: false };

  ngOnInit(): void {
    const queryTab = this.route.snapshot.queryParamMap.get('tab');
    if (queryTab === 'address') this.tab.set('address');
    this.loadProfile();
  }

  loadProfile(): void {
    this.loading.set(true);
    this.accountService.getProfile().subscribe({
      next: (res) => {
        this.profile.set(res);
        this.profileForm = {
          fullName: res.fullName || '',
          phone: res.phoneNumber || '',
          birthDate: res.birthDate || '',
        };
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.toast.error('Không thể tải hồ sơ cá nhân.');
      },
    });
  }

  saveProfile(): void {
    this.savingProfile.set(true);
    this.accountService.updateProfile(this.profileForm).subscribe({
      next: (res) => {
        this.savingProfile.set(false);
        this.profile.set(res);
        this.toast.success('Đã cập nhật hồ sơ cá nhân.');
      },
      error: (err: HttpErrorResponse) => {
        this.savingProfile.set(false);
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Cập nhật hồ sơ thất bại.');
      },
    });
  }

  openAddAddress(): void {
    this.editingAddrId.set(null);
    this.addrForm = { recipientName: '', recipientPhone: '', address: '', defaultAddress: false };
    this.addrModalOpen.set(true);
  }

  openEditAddress(addr: ShippingAddressDto): void {
    this.editingAddrId.set(addr.id);
    this.addrForm = {
      recipientName: addr.recipientName,
      recipientPhone: addr.recipientPhone,
      address: addr.address,
      defaultAddress: addr.defaultAddress,
    };
    this.addrModalOpen.set(true);
  }

  saveAddress(): void {
    if (!this.addrForm.address.trim()) {
      this.toast.warning('Vui lòng nhập địa chỉ chi tiết.');
      return;
    }
    const id = this.editingAddrId();
    const req$ = id
      ? this.accountService.updateAddress(id, this.addrForm)
      : this.accountService.addAddress(this.addrForm);

    req$.subscribe({
      next: () => {
        this.addrModalOpen.set(false);
        this.toast.success(id ? 'Đã cập nhật địa chỉ.' : 'Đã thêm địa chỉ mới.');
        this.loadProfile();
      },
      error: (err: HttpErrorResponse) => {
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể lưu địa chỉ.');
      },
    });
  }

  setDefault(id: number): void {
    this.accountService.setDefaultAddress(id).subscribe({
      next: () => {
        this.toast.success('Đã đổi địa chỉ mặc định.');
        this.loadProfile();
      },
      error: () => this.toast.error('Không thể đặt địa chỉ mặc định.'),
    });
  }

  async deleteAddress(id: number): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Xóa địa chỉ',
      message: 'Bạn có chắc muốn xóa địa chỉ giao hàng này?',
      confirmText: 'Xóa',
      variant: 'danger',
    });
    if (!ok) return;

    this.accountService.deleteAddress(id).subscribe({
      next: () => {
        this.toast.success('Đã xóa địa chỉ.');
        this.loadProfile();
      },
      error: () => this.toast.error('Không thể xóa địa chỉ.'),
    });
  }
}
