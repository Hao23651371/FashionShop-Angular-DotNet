import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_CONFIG } from '../../core/config/api.config';
import {
  PagedResponse,
  ProductCardDto,
  ProductDetailResponse,
  PublicCategoryDto,
  WishlistResponse,
  WishlistToggleResponse,
} from '../../core/models/api.models';

export interface SaleCouponDto {
  id: number;
  code: string;
  name: string;
  description: string | null;
  discountType: 'PERCENT' | 'FIXED_AMOUNT' | 'FREESHIP';
  discountValue: number;
  maxDiscount: number | null;
  minOrderValue: number | null;
  endDate: string;
}

export interface SalePageResponse {
  products: ProductCardDto[];
  totalCount: number;
  maxDiscount: number;
  coupons: SaleCouponDto[];
}

export interface ShopFilterParams {
  keyword?: string;
  categoryId?: number | null;
  gender?: string;
  priceRange?: string;
  sort?: string;
  onSaleOnly?: boolean;
  page?: number;
  pageSize?: number;
}

@Injectable({ providedIn: 'root' })
export class StorefrontService {
  private readonly http = inject(HttpClient);
  private readonly base = API_CONFIG.baseUrl;

  getCategories(): Observable<PublicCategoryDto[]> {
    return this.http.get<PublicCategoryDto[]>(`${this.base}/categories`);
  }

  getLatestProducts(page = 1, pageSize = 10): Observable<PagedResponse<ProductCardDto>> {
    return this.http.get<PagedResponse<ProductCardDto>>(`${this.base}/products/latest`, {
      params: { page: String(page), pageSize: String(pageSize) },
    });
  }

  getShopProducts(filters: ShopFilterParams): Observable<PagedResponse<ProductCardDto>> {
    let params = new HttpParams()
      .set('page', String(filters.page ?? 1))
      .set('pageSize', String(filters.pageSize ?? 12));

    if (filters.keyword?.trim()) params = params.set('keyword', filters.keyword.trim());
    if (filters.categoryId) params = params.set('categoryId', String(filters.categoryId));
    if (filters.gender && filters.gender !== 'ALL') params = params.set('gender', filters.gender);
    if (filters.priceRange) params = params.set('priceRange', filters.priceRange);
    if (filters.sort) params = params.set('sort', filters.sort);
    if (filters.onSaleOnly) params = params.set('onSaleOnly', 'true');

    return this.http.get<PagedResponse<ProductCardDto>>(`${this.base}/products`, { params });
  }

  getProductDetail(id: number): Observable<ProductDetailResponse> {
    return this.http.get<ProductDetailResponse>(`${this.base}/products/${id}`);
  }

  getSalePage(gender = 'ALL', sort = 'discount-desc'): Observable<SalePageResponse> {
    return this.http.get<SalePageResponse>(`${this.base}/sale`, {
      params: { gender, sort },
    });
  }

  // Wishlist
  getWishlist(): Observable<WishlistResponse> {
    return this.http.get<WishlistResponse>(`${this.base}/wishlist`);
  }

  toggleWishlist(productId: number): Observable<WishlistToggleResponse> {
    return this.http.post<WishlistToggleResponse>(`${this.base}/wishlist/toggle/${productId}`, {});
  }

  removeFromWishlist(productId: number): Observable<{ count: number }> {
    return this.http.delete<{ count: number }>(`${this.base}/wishlist/${productId}`);
  }

  clearWishlist(): Observable<{ count: number }> {
    return this.http.delete<{ count: number }>(`${this.base}/wishlist`);
  }

  // Quick add to cart
  addToCart(variantId: number, quantity = 1): Observable<{ cartCount: number; subtotal: number; message?: string }> {
    return this.http.post<{ cartCount: number; subtotal: number; message?: string }>(
      `${this.base}/cart/items`,
      { variantId, quantity },
    );
  }
}
