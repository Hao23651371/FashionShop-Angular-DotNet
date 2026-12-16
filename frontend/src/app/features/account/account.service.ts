import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_CONFIG } from '../../core/config/api.config';
import { MessageResponse } from '../../core/models/api.models';

export interface ShippingAddressDto {
  id: number;
  recipientName: string;
  recipientPhone: string;
  address: string;
  defaultAddress: boolean;
}

export interface AccountProfileResponse {
  profileId: number;
  fullName: string;
  phoneNumber: string | null;
  birthDate: string | null;
  email: string;
  lastLoginAt: string | null;
  orderCount: number;
  processingCount: number;
  wishlistCount: number;
  defaultAddress: string | null;
  addresses: ShippingAddressDto[];
}

export interface UpdateCustomerProfileRequest {
  fullName: string;
  phone: string;
  birthDate: string;
}

export interface AddressUpsertRequest {
  recipientName?: string;
  recipientPhone?: string;
  address: string;
  defaultAddress?: boolean;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_CONFIG.baseUrl}/account`;

  getProfile(): Observable<AccountProfileResponse> {
    return this.http.get<AccountProfileResponse>(`${this.base}/profile`);
  }

  updateProfile(payload: UpdateCustomerProfileRequest): Observable<AccountProfileResponse> {
    return this.http.put<AccountProfileResponse>(`${this.base}/profile`, payload);
  }

  changePassword(payload: ChangePasswordRequest): Observable<MessageResponse> {
    return this.http.put<MessageResponse>(`${this.base}/password`, payload);
  }

  addAddress(payload: AddressUpsertRequest): Observable<ShippingAddressDto> {
    return this.http.post<ShippingAddressDto>(`${this.base}/addresses`, payload);
  }

  updateAddress(id: number, payload: AddressUpsertRequest): Observable<ShippingAddressDto> {
    return this.http.put<ShippingAddressDto>(`${this.base}/addresses/${id}`, payload);
  }

  setDefaultAddress(id: number): Observable<MessageResponse> {
    return this.http.patch<MessageResponse>(`${this.base}/addresses/${id}/default`, {});
  }

  deleteAddress(id: number): Observable<MessageResponse> {
    return this.http.delete<MessageResponse>(`${this.base}/addresses/${id}`);
  }
}
