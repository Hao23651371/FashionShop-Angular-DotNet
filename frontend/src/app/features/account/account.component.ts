import { ALL_PROVINCES, VIETNAM_LOCATIONS } from './locations';
import { map, finalize } from 'rxjs';
import { AccountMenuComponent } from './account-menu.component';
import { DatePipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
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
  imports: [AccountMenuComponent, DatePipe, FormsModule, RouterLink],
  templateUrl: './account.component.html',
  styleUrl: './account.scss',
})
export class AccountComponent implements OnInit {
  private readonly accountService = inject(AccountService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);

  readonly tab = toSignal(
    this.route.queryParamMap.pipe(
      map((params) =>
        params.get('tab') === 'address' ? ('address' as const) : ('profile' as const),
      ),
    ),
    { initialValue: 'profile' as const },
  );
  readonly provinces = ALL_PROVINCES;
  province = '';
  district = '';
  ward = '';
  manual = false;
  readonly savingAddress = signal(false);
  get districts() {
    return VIETNAM_LOCATIONS.find((p) => p.name === this.province)?.districts ?? [];
  }
  get wards() {
    return this.districts.find((d) => d.name === this.district)?.wards ?? [];
  }
  readonly profileError = signal('');
  editProfile(dialog: HTMLDialogElement) {
    const p = this.profile()!;
    this.profileForm = {
      fullName: p.fullName,
      phone: p.phoneNumber ?? '',
      birthDate: p.birthDate ?? '',
    };
    this.profileError.set('');
    dialog.showModal();
  }
  readonly loading = signal(true);
  readonly savingProfile = signal(false);
  readonly profile = signal<AccountProfileResponse | null>(null);

  profileForm = { fullName: '', phone: '', birthDate: '' };

  readonly addrModalOpen = signal(false);
  readonly editingAddrId = signal<number | null>(null);
  addrForm: AddressUpsertRequest = {
    recipientName: '',
    recipientPhone: '',
    address: '',
    defaultAddress: false,
  };

  ngOnInit(): void {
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

  saveProfile(dialog: HTMLDialogElement): void {
    if (this.savingProfile()) return;
    this.profileError.set('');
    this.savingProfile.set(true);
    this.accountService.updateProfile(this.profileForm).subscribe({
      next: (res) => {
        this.savingProfile.set(false);
        this.profile.set(res);
        dialog.close();
        this.toast.success('Đã cập nhật hồ sơ cá nhân.');
      },
      error: (err: HttpErrorResponse) => {
        this.savingProfile.set(false);
        this.profileError.set(
          (err.error as ApiErrorResponse)?.message || 'Cập nhật hồ sơ thất bại.',
        );
      },
    });
  }

  openAddAddress(): void {
    this.editingAddrId.set(null);
    this.province = this.district = this.ward = '';
    this.manual = false;
    this.addrForm = {
      recipientName: this.profile()?.fullName ?? '',
      recipientPhone: this.profile()?.phoneNumber ?? '',
      address: '',
      defaultAddress: false,
    };
    this.addrModalOpen.set(true);
  }

  openEditAddress(addr: ShippingAddressDto): void {
    this.editingAddrId.set(addr.id);
    const parts = addr.address.split(', ');
    this.manual = parts.length < 4;
    this.province = this.manual ? '' : parts.pop()!;
    this.district = this.manual ? '' : parts.pop()!;
    this.ward = this.manual ? '' : parts.pop()!;
    this.addrForm = {
      recipientName: addr.recipientName,
      recipientPhone: addr.recipientPhone,
      address: parts.join(', '),
      defaultAddress: addr.defaultAddress,
    };
    this.addrModalOpen.set(true);
  }

  saveAddress(): void {
    if (!this.addrForm.address.trim()) {
      this.toast.warning('Vui lòng nhập địa chỉ chi tiết.');
      return;
    }
    if (this.savingAddress()) return;
    const address = (
      this.manual
        ? [this.addrForm.address]
        : [this.addrForm.address, this.ward, this.district, this.province]
    )
      .map((s) => s.trim())
      .join(', ');
    if (address.length > 255) {
      this.toast.warning('Địa chỉ tối đa 255 ký tự.');
      return;
    }
    const payload = { ...this.addrForm, address };
    this.savingAddress.set(true);
    const id = this.editingAddrId();
    const req$ = id
      ? this.accountService.updateAddress(id, payload)
      : this.accountService.addAddress(payload);

    req$.pipe(finalize(() => this.savingAddress.set(false))).subscribe({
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
