import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_CONFIG } from '../../core/config/api.config';
import { CartResponse } from '../../core/models/api.models';

export interface CartMutationResponse {
  cartCount: number;
  subtotal: number;
  itemQuantity?: number;
  message?: string;
}

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_CONFIG.baseUrl}/cart`;

  getCart(): Observable<CartResponse> {
    return this.http.get<CartResponse>(this.base);
  }

  addItem(variantId: number, quantity = 1): Observable<CartMutationResponse> {
    return this.http.post<CartMutationResponse>(`${this.base}/items`, { variantId, quantity });
  }

  updateQuantity(cartItemId: number, quantity: number): Observable<CartMutationResponse> {
    return this.http.put<CartMutationResponse>(`${this.base}/items/${cartItemId}`, { quantity });
  }

  removeItem(cartItemId: number): Observable<CartMutationResponse> {
    return this.http.delete<CartMutationResponse>(`${this.base}/items/${cartItemId}`);
  }

  clearCart(): Observable<CartMutationResponse> {
    return this.http.delete<CartMutationResponse>(this.base);
  }
}
