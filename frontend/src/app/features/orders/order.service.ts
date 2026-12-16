import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_CONFIG } from '../../core/config/api.config';
import { OrderDetailResponse } from '../../core/models/api.models';

export interface CustomerOrdersResponse {
  currentTab: string;
  orders: OrderDetailResponse[];
  totalCount: number;
  tabCounts: Record<string, number>;
}

@Injectable({ providedIn: 'root' })
export class OrderService {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_CONFIG.baseUrl}/orders`;

  getMyOrders(status = 'all'): Observable<CustomerOrdersResponse> {
    return this.http.get<CustomerOrdersResponse>(this.base, { params: { status } });
  }

  getOrderDetail(id: number): Observable<OrderDetailResponse> {
    return this.http.get<OrderDetailResponse>(`${this.base}/${id}`);
  }

  cancelOrder(id: number, reason?: string): Observable<OrderDetailResponse> {
    return this.http.post<OrderDetailResponse>(`${this.base}/${id}/cancel`, {
      reason: reason?.trim() || 'Khách hàng tự hủy đơn',
    });
  }
}
