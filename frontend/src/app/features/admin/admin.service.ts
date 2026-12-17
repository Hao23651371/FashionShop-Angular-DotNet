import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_CONFIG } from '../../core/config/api.config';
import {
  ActionMessageResponse,
  AdminCategoryDto,
  AdminCouponDto,
  AdminUserDto,
  InventoryVariantRowDto,
  MessageResponse,
  OrderDetailResponse,
  PagedResponse,
  StockHistoryItemDto,
} from '../../core/models/api.models';
import { CategoryStatus, Role } from '../../core/models/enums';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_CONFIG.baseUrl}/admin`;

  // ===== Categories =====
  getCategories(params: { page?: number; pageSize?: number; keyword?: string; status?: string }): Observable<{
    paged: PagedResponse<AdminCategoryDto>;
    categoryCount: number;
    visibleCategoryCount: number;
    hiddenCategoryCount: number;
    totalCategorizedProducts: number;
  }> {
    let p = new HttpParams().set('page', String(params.page ?? 1)).set('pageSize', String(params.pageSize ?? 10));
    if (params.keyword?.trim()) p = p.set('keyword', params.keyword.trim());
    if (params.status) p = p.set('status', params.status);
    return this.http.get<any>(`${this.base}/categories`, { params: p });
  }

  createCategory(payload: { name: string; status: CategoryStatus }): Observable<AdminCategoryDto> {
    return this.http.post<AdminCategoryDto>(`${this.base}/categories`, payload);
  }

  updateCategory(id: number, payload: { name: string; status: CategoryStatus }): Observable<AdminCategoryDto> {
    return this.http.put<AdminCategoryDto>(`${this.base}/categories/${id}`, payload);
  }

  hideCategory(id: number): Observable<AdminCategoryDto> {
    return this.http.patch<AdminCategoryDto>(`${this.base}/categories/${id}/hide`, {});
  }

  showCategory(id: number): Observable<AdminCategoryDto> {
    return this.http.patch<AdminCategoryDto>(`${this.base}/categories/${id}/show`, {});
  }

  deleteCategory(id: number): Observable<MessageResponse> {
    return this.http.delete<MessageResponse>(`${this.base}/categories/${id}`);
  }

  // ===== Products =====
  getProducts(params: {
    page?: number;
    pageSize?: number;
    keyword?: string;
    categoryId?: number | null;
    status?: string;
    stock?: string;
  }): Observable<any> {
    let p = new HttpParams().set('page', String(params.page ?? 1)).set('pageSize', String(params.pageSize ?? 10));
    if (params.keyword?.trim()) p = p.set('keyword', params.keyword.trim());
    if (params.categoryId) p = p.set('categoryId', String(params.categoryId));
    if (params.status) p = p.set('status', params.status);
    if (params.stock) p = p.set('stock', params.stock);
    return this.http.get<any>(`${this.base}/products`, { params: p });
  }

  getProductFormMeta(mode: 'create' | 'edit' = 'create'): Observable<{
    categories: AdminCategoryDto[];
    standardSizes: string[];
    standardColors: string[];
  }> {
    return this.http.get<any>(`${this.base}/products/form-meta`, { params: { mode } });
  }

  getProductForEdit(id: number): Observable<any> {
    return this.http.get<any>(`${this.base}/products/${id}`);
  }

  createProduct(formData: FormData): Observable<any> {
    return this.http.post<any>(`${this.base}/products`, formData);
  }

  updateProduct(id: number, formData: FormData): Observable<any> {
    return this.http.put<any>(`${this.base}/products/${id}`, formData);
  }

  toggleProductStatus(id: number): Observable<any> {
    return this.http.patch<any>(`${this.base}/products/${id}/toggle-status`, {});
  }

  deleteProduct(id: number): Observable<MessageResponse> {
    return this.http.delete<MessageResponse>(`${this.base}/products/${id}`);
  }

  // ===== Inventory =====
  getInventory(params: {
    page?: number;
    pageSize?: number;
    keyword?: string;
    categoryId?: number | null;
    stockStatus?: string;
  }): Observable<{
    paged: PagedResponse<InventoryVariantRowDto>;
    inventoryValue: number;
    totalVariants: number;
    totalStockQuantity: number;
    outOfStockCount: number;
    lowStockCount: number;
    availableCount: number;
  }> {
    let p = new HttpParams().set('page', String(params.page ?? 1)).set('pageSize', String(params.pageSize ?? 10));
    if (params.keyword?.trim()) p = p.set('keyword', params.keyword.trim());
    if (params.categoryId) p = p.set('categoryId', String(params.categoryId));
    if (params.stockStatus && params.stockStatus !== 'ALL') p = p.set('stockStatus', params.stockStatus);
    return this.http.get<any>(`${this.base}/inventory`, { params: p });
  }

  importStock(payload: {
    supplier?: string;
    reason?: string;
    items: { variantId: number; quantity: number; importPrice?: number | null }[];
  }): Observable<{ receiptCode: string; itemsCount: number; message: string }> {
    return this.http.post<any>(`${this.base}/inventory/import`, payload);
  }

  auditStock(payload: {
    reason?: string;
    items: { variantId: number; actualStock: number; itemReason?: string }[];
  }): Observable<{ auditCode: string; totalDiff: number; changedItemCount: number; message: string }> {
    return this.http.post<any>(`${this.base}/inventory/audit`, payload);
  }

  getStockHistory(params: {
    page?: number;
    pageSize?: number;
    keyword?: string;
    startDate?: string;
    endDate?: string;
    movementType?: string;
    performer?: string;
  }): Observable<PagedResponse<StockHistoryItemDto>> {
    let p = new HttpParams().set('page', String(params.page ?? 1)).set('pageSize', String(params.pageSize ?? 10));
    if (params.keyword?.trim()) p = p.set('keyword', params.keyword.trim());
    if (params.startDate) p = p.set('startDate', params.startDate);
    if (params.endDate) p = p.set('endDate', params.endDate);
    if (params.movementType && params.movementType !== 'ALL') p = p.set('movementType', params.movementType);
    if (params.performer && params.performer !== 'ALL') p = p.set('performer', params.performer);
    return this.http.get<PagedResponse<StockHistoryItemDto>>(`${this.base}/inventory/history`, { params: p });
  }

  getVariantHistory(variantId: number): Observable<StockHistoryItemDto[]> {
    return this.http.get<StockHistoryItemDto[]>(`${this.base}/inventory/variants/${variantId}/history`);
  }

  // ===== Orders =====
  getOrders(params: { q?: string; status?: string; payment?: string; from?: string; to?: string }): Observable<{
    orders: OrderDetailResponse[];
    counts: Record<string, number>;
  }> {
    let p = new HttpParams();
    if (params.q?.trim()) p = p.set('q', params.q.trim());
    if (params.status) p = p.set('status', params.status);
    if (params.payment) p = p.set('payment', params.payment);
    if (params.from) p = p.set('from', params.from);
    if (params.to) p = p.set('to', params.to);
    return this.http.get<any>(`${this.base}/orders`, { params: p });
  }

  getOrderDetail(id: number): Observable<any> {
    return this.http.get<any>(`${this.base}/orders/${id}`);
  }

  updateOrderStatus(id: number, status: string, cancelReason?: string): Observable<any> {
    return this.http.patch<any>(`${this.base}/orders/${id}/status`, { status, cancelReason });
  }

  markBankPaid(id: number): Observable<any> {
    return this.http.post<any>(`${this.base}/orders/${id}/mark-bank-paid`, {});
  }

  markCodPaid(id: number): Observable<any> {
    return this.http.post<any>(`${this.base}/orders/${id}/mark-cod-paid`, {});
  }

  // ===== Coupons =====
  getCoupons(): Observable<{ coupons: AdminCouponDto[]; stats: any }> {
    return this.http.get<any>(`${this.base}/coupons`);
  }

  createCoupon(payload: any): Observable<AdminCouponDto> {
    return this.http.post<AdminCouponDto>(`${this.base}/coupons`, payload);
  }

  updateCoupon(id: number, payload: any): Observable<AdminCouponDto> {
    return this.http.put<AdminCouponDto>(`${this.base}/coupons/${id}`, payload);
  }

  toggleCouponStatus(id: number): Observable<AdminCouponDto> {
    return this.http.patch<AdminCouponDto>(`${this.base}/coupons/${id}/toggle-status`, {});
  }

  deleteCoupon(id: number): Observable<{ action: string; message: string }> {
    return this.http.delete<any>(`${this.base}/coupons/${id}`);
  }

  exportCouponsExcel(): Observable<Blob> {
    return this.http.get(`${this.base}/coupons/export`, { responseType: 'blob' });
  }

  // ===== Users (ADMIN only) =====
  getUsers(params: {
    keyword?: string;
    role?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  }): Observable<{ paged: PagedResponse<AdminUserDto>; stats: any }> {
    let p = new HttpParams().set('page', String(params.page ?? 1)).set('pageSize', String(params.pageSize ?? 10));
    if (params.keyword?.trim()) p = p.set('keyword', params.keyword.trim());
    if (params.role) p = p.set('role', params.role);
    if (params.status) p = p.set('status', params.status);
    return this.http.get<any>(`${this.base}/users`, { params: p });
  }

  createUser(payload: any): Observable<AdminUserDto> {
    return this.http.post<AdminUserDto>(`${this.base}/users`, payload);
  }

  resetUserPassword(id: number): Observable<{ message: string; defaultPassword: string }> {
    return this.http.post<any>(`${this.base}/users/${id}/reset-password`, {});
  }

  toggleUserStatus(id: number): Observable<AdminUserDto> {
    return this.http.patch<AdminUserDto>(`${this.base}/users/${id}/toggle-status`, {});
  }

  updateUserRole(id: number, role: Role): Observable<AdminUserDto> {
    return this.http.patch<AdminUserDto>(`${this.base}/users/${id}/role`, { role });
  }

  deleteUser(id: number): Observable<MessageResponse> {
    return this.http.delete<MessageResponse>(`${this.base}/users/${id}`);
  }

  // ===== Dashboard, Statistics, Embeddings & Admin Account =====
  getDashboard(params: { date?: string; month?: number; year?: number }): Observable<any> {
    let p = new HttpParams();
    if (params.date) p = p.set('date', params.date);
    if (params.month) p = p.set('month', String(params.month));
    if (params.year) p = p.set('year', String(params.year));
    return this.http.get<any>(`${this.base}/dashboard`, { params: p });
  }

  updateDashboardTarget(payload: {
    monthlyTarget: number;
    highlightNote?: string;
    targetMonth?: number;
    targetYear?: number;
  }): Observable<any> {
    return this.http.put<any>(`${this.base}/dashboard/target`, payload);
  }

  quickConfirmOrder(id: number): Observable<ActionMessageResponse> {
    return this.http.post<ActionMessageResponse>(`${this.base}/dashboard/quick-confirm/${id}`, {});
  }

  quickConfirmAllOrders(): Observable<{ count: number; message: string }> {
    return this.http.post<any>(`${this.base}/dashboard/quick-confirm-all`, {});
  }

  quickCancelOrder(id: number, reason?: string): Observable<ActionMessageResponse> {
    return this.http.post<ActionMessageResponse>(`${this.base}/dashboard/quick-cancel/${id}`, { reason });
  }

  getStatistics(startDate?: string, endDate?: string): Observable<any> {
    let p = new HttpParams();
    if (startDate) p = p.set('startDate', startDate);
    if (endDate) p = p.set('endDate', endDate);
    return this.http.get<any>(`${this.base}/statistics`, { params: p });
  }

  exportStatisticsExcel(startDate?: string, endDate?: string): Observable<Blob> {
    let p = new HttpParams();
    if (startDate) p = p.set('startDate', startDate);
    if (endDate) p = p.set('endDate', endDate);
    return this.http.get(`${this.base}/statistics/export`, { params: p, responseType: 'blob' });
  }

  rebuildEmbeddings(): Observable<{ indexedCount: number; message: string }> {
    return this.http.post<any>(`${this.base}/embeddings/rebuild`, {});
  }

  getAdminAccount(): Observable<any> {
    return this.http.get<any>(`${this.base}/account`);
  }

  updateAdminProfile(payload: { fullName: string; phoneNumber?: string; birthDate?: string }): Observable<any> {
    return this.http.put<any>(`${this.base}/account/profile`, payload);
  }

  changeAdminPassword(payload: { currentPassword: string; newPassword: string; confirmPassword: string }): Observable<MessageResponse> {
    return this.http.put<MessageResponse>(`${this.base}/account/password`, payload);
  }
}
