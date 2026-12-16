import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ApiErrorResponse,
  InventoryVariantRowDto,
  StockHistoryItemDto,
} from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';
import { PaginationComponent } from '../../shared/components/pagination.component';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-inventory',
  standalone: true,
  imports: [FormsModule, DatePipe, PaginationComponent],
  template: `
    <div class="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
      <div>
        <h1 class="h4 fw-bold mb-1">Quản lý Kho hàng</h1>
        <small class="text-muted">Tồn kho theo biến thể SKU, nhập kho, kiểm kê &amp; nhật ký biến động</small>
      </div>
      <div class="d-flex gap-2">
        <button type="button" class="btn btn-dark btn-sm" (click)="openImportModal()">
          <i class="bi bi-box-arrow-in-down me-1"></i>Lập phiếu nhập kho
        </button>
        <button type="button" class="btn btn-outline-dark btn-sm" (click)="openAuditModal()">
          <i class="bi bi-clipboard-check me-1"></i>Lập phiếu kiểm kê
        </button>
      </div>
    </div>

    <!-- Tabs -->
    <ul class="nav nav-tabs mb-4">
      <li class="nav-item">
        <button type="button" class="nav-link" [class.active]="tab() === 'stock'" (click)="switchTab('stock')">
          Tồn kho SKU
        </button>
      </li>
      <li class="nav-item">
        <button type="button" class="nav-link" [class.active]="tab() === 'history'" (click)="switchTab('history')">
          Lịch sử biến động kho
        </button>
      </li>
    </ul>

    @if (tab() === 'stock') {
      <div class="row g-3 mb-4">
        <div class="col-6 col-md-3"><div class="custom-card p-3"><small class="text-muted">Tổng SKU</small><div class="h4 fw-bold mb-0">{{ summary().totalVariants }}</div></div></div>
        <div class="col-6 col-md-3"><div class="custom-card p-3"><small class="text-muted">Tổng tồn kho</small><div class="h4 fw-bold text-primary mb-0">{{ summary().totalStock }}</div></div></div>
        <div class="col-6 col-md-3"><div class="custom-card p-3"><small class="text-muted">Sắp hết (1–4)</small><div class="h4 fw-bold text-warning mb-0">{{ summary().low }}</div></div></div>
        <div class="col-6 col-md-3"><div class="custom-card p-3"><small class="text-muted">Hết hàng (0)</small><div class="h4 fw-bold text-danger mb-0">{{ summary().out }}</div></div></div>
      </div>

      <div class="custom-card p-3 mb-4">
        <div class="row g-2">
          <div class="col-md-5">
            <input type="search" class="form-control form-control-sm" [(ngModel)]="keyword" (keyup.enter)="loadStock(1)" placeholder="Tìm SKU, tên sản phẩm..." />
          </div>
          <div class="col-md-3">
            <select class="form-select form-select-sm" [(ngModel)]="stockStatus" (ngModelChange)="loadStock(1)">
              <option value="ALL">Tất cả mức tồn</option>
              <option value="OUT">Hết hàng (0)</option>
              <option value="LOW">Sắp hết (1–4)</option>
              <option value="AVAILABLE">Còn hàng (≥ 5)</option>
            </select>
          </div>
          <div class="col-md-2">
            <button type="button" class="btn btn-dark btn-sm w-100" (click)="loadStock(1)">Lọc</button>
          </div>
        </div>
      </div>

      <div class="custom-card overflow-hidden">
        <div class="table-responsive">
          <table class="table table-hover align-middle small mb-0">
            <thead class="table-light">
              <tr>
                <th>SKU</th>
                <th>Sản phẩm</th>
                <th>Màu / Size</th>
                <th class="text-center">Tồn kho</th>
                <th class="text-end">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              @for (v of stockRows(); track v.variantId) {
                <tr>
                  <td class="font-monospace fw-semibold">{{ v.sku || '#' + v.variantId }}</td>
                  <td>
                    <div class="fw-semibold">{{ v.productName }}</div>
                    <small class="text-muted">{{ v.categoryName }}</small>
                  </td>
                  <td>{{ v.color }} / {{ v.size }}</td>
                  <td class="text-center">
                    <span class="badge" [class.bg-danger]="v.stockLevel === 'OUT'" [class.bg-warning]="v.stockLevel === 'LOW'" [class.text-dark]="v.stockLevel === 'LOW'" [class.bg-success]="v.stockLevel === 'AVAILABLE'">
                      {{ v.stockQuantity }}
                    </span>
                  </td>
                  <td class="text-end">
                    <div class="btn-group btn-group-sm">
                      <button type="button" class="btn btn-outline-dark" (click)="openImportModal(v)">Nhập</button>
                      <button type="button" class="btn btn-outline-primary" (click)="openAuditModal(v)">Kiểm kê</button>
                      <button type="button" class="btn btn-outline-secondary" (click)="viewHistory(v)">Lịch sử</button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="p-3 border-top">
          <app-pagination [page]="stockPage()" [totalPages]="stockTotalPages()" (pageChange)="loadStock($event)" />
        </div>
      </div>
    }

    @if (tab() === 'history') {
      <div class="custom-card overflow-hidden">
        <div class="table-responsive">
          <table class="table table-hover align-middle small mb-0">
            <thead class="table-light">
              <tr>
                <th>Thời gian</th>
                <th>Mã phiếu / Đơn</th>
                <th>Loại</th>
                <th>SKU / Sản phẩm</th>
                <th class="text-center">Biến động</th>
                <th class="text-center">Tồn sau</th>
                <th>Người thực hiện &amp; Lý do</th>
              </tr>
            </thead>
            <tbody>
              @for (h of historyRows(); track h.id) {
                <tr>
                  <td>{{ h.createdAt | date: 'dd/MM/yyyy HH:mm' }}</td>
                  <td class="font-monospace">{{ h.receiptCode || h.orderCode || '-' }}</td>
                  <td><span class="badge bg-light text-dark border">{{ h.type }}</span></td>
                  <td>
                    <div class="fw-semibold">{{ h.productName }}</div>
                    <small class="text-muted">{{ h.sku }} ({{ h.color }}/{{ h.size }})</small>
                  </td>
                  <td class="text-center fw-bold" [class.text-success]="h.quantityChange > 0" [class.text-danger]="h.quantityChange < 0">
                    {{ h.quantityChange > 0 ? '+' + h.quantityChange : h.quantityChange }}
                  </td>
                  <td class="text-center fw-semibold">{{ h.stockAfter }}</td>
                  <td>
                    <div>{{ h.performedByName }}</div>
                    <small class="text-muted">{{ h.reason }}</small>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="p-3 border-top">
          <app-pagination [page]="historyPage()" [totalPages]="historyTotalPages()" (pageChange)="loadHistory($event)" />
        </div>
      </div>
    }

    <!-- Import Modal -->
    @if (importOpen()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content border-0 shadow-lg rounded-4">
            <div class="modal-header border-0 pb-0">
              <h5 class="modal-title fw-bold">Phiếu nhập kho</h5>
              <button type="button" class="btn-close" (click)="importOpen.set(false)"></button>
            </div>
            <form (ngSubmit)="submitImport()">
              <div class="modal-body small">
                <div class="mb-2">
                  <label class="form-label fw-semibold">ID Biến thể (Variant ID)</label>
                  <input type="number" name="variantId" class="form-control form-control-sm" [(ngModel)]="importForm.variantId" required />
                </div>
                <div class="row g-2 mb-2">
                  <div class="col-6">
                    <label class="form-label fw-semibold">Số lượng nhập (&gt; 0)</label>
                    <input type="number" name="quantity" class="form-control form-control-sm" min="1" [(ngModel)]="importForm.quantity" required />
                  </div>
                  <div class="col-6">
                    <label class="form-label fw-semibold">Giá nhập (VNĐ)</label>
                    <input type="number" name="importPrice" class="form-control form-control-sm" min="0" [(ngModel)]="importForm.importPrice" />
                  </div>
                </div>
                <div class="mb-2">
                  <label class="form-label fw-semibold">Nhà cung cấp</label>
                  <input type="text" name="supplier" class="form-control form-control-sm" [(ngModel)]="importForm.supplier" />
                </div>
                <div>
                  <label class="form-label fw-semibold">Lý do</label>
                  <input type="text" name="reason" class="form-control form-control-sm" [(ngModel)]="importForm.reason" />
                </div>
              </div>
              <div class="modal-footer border-0 pt-0">
                <button type="button" class="btn btn-outline-secondary btn-sm" (click)="importOpen.set(false)">Hủy</button>
                <button type="submit" class="btn btn-dark btn-sm">Xác nhận nhập kho</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    }

    <!-- Audit Modal -->
    @if (auditOpen()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content border-0 shadow-lg rounded-4">
            <div class="modal-header border-0 pb-0">
              <h5 class="modal-title fw-bold">Phiếu kiểm kê tồn kho</h5>
              <button type="button" class="btn-close" (click)="auditOpen.set(false)"></button>
            </div>
            <form (ngSubmit)="submitAudit()">
              <div class="modal-body small">
                <div class="mb-2">
                  <label class="form-label fw-semibold">ID Biến thể (Variant ID)</label>
                  <input type="number" name="variantId" class="form-control form-control-sm" [(ngModel)]="auditForm.variantId" required />
                </div>
                <div class="mb-2">
                  <label class="form-label fw-semibold">Tồn thực tế (≥ 0)</label>
                  <input type="number" name="actualStock" class="form-control form-control-sm" min="0" [(ngModel)]="auditForm.actualStock" required />
                </div>
                <div>
                  <label class="form-label fw-semibold">Lý do kiểm kê</label>
                  <input type="text" name="reason" class="form-control form-control-sm" [(ngModel)]="auditForm.reason" />
                </div>
              </div>
              <div class="modal-footer border-0 pt-0">
                <button type="button" class="btn btn-outline-secondary btn-sm" (click)="auditOpen.set(false)">Hủy</button>
                <button type="submit" class="btn btn-dark btn-sm">Lưu kiểm kê</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    }

    <!-- Quick Variant History Modal -->
    @if (variantHistoryModal().length > 0) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1">
        <div class="modal-dialog modal-lg modal-dialog-centered">
          <div class="modal-content border-0 shadow-lg rounded-4">
            <div class="modal-header border-0 pb-0">
              <h5 class="modal-title fw-bold">Lịch sử biến thể</h5>
              <button type="button" class="btn-close" (click)="variantHistoryModal.set([])"></button>
            </div>
            <div class="modal-body small" style="max-height: 400px; overflow-y: auto">
              @for (h of variantHistoryModal(); track h.id) {
                <div class="border-bottom py-2 d-flex justify-content-between">
                  <div>
                    <strong>{{ h.type }}</strong> ({{ h.receiptCode || h.orderCode || '-' }}) — {{ h.reason }}
                    <div class="text-muted">{{ h.performedByName }} • {{ h.createdAt | date: 'dd/MM/yyyy HH:mm' }}</div>
                  </div>
                  <div class="text-end">
                    <span class="fw-bold">{{ h.quantityChange > 0 ? '+' + h.quantityChange : h.quantityChange }}</span>
                    <div class="text-muted">Sau: {{ h.stockAfter }}</div>
                  </div>
                </div>
              }
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class AdminInventoryComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);

  readonly tab = signal<'stock' | 'history'>('stock');
  readonly stockRows = signal<InventoryVariantRowDto[]>([]);
  readonly stockPage = signal(1);
  readonly stockTotalPages = signal(1);
  readonly summary = signal({ totalVariants: 0, totalStock: 0, low: 0, out: 0 });

  readonly historyRows = signal<StockHistoryItemDto[]>([]);
  readonly historyPage = signal(1);
  readonly historyTotalPages = signal(1);
  readonly variantHistoryModal = signal<StockHistoryItemDto[]>([]);

  keyword = '';
  stockStatus = 'ALL';

  readonly importOpen = signal(false);
  importForm = { variantId: 0, quantity: 10, importPrice: 0, supplier: '', reason: 'Nhập hàng vào kho' };

  readonly auditOpen = signal(false);
  auditForm = { variantId: 0, actualStock: 0, reason: 'Kiểm kê định kỳ' };

  ngOnInit(): void {
    this.loadStock(1);
  }

  switchTab(t: 'stock' | 'history'): void {
    this.tab.set(t);
    if (t === 'history') this.loadHistory(1);
    else this.loadStock(1);
  }

  loadStock(p: number): void {
    this.admin.getInventory({ page: p, pageSize: 10, keyword: this.keyword, stockStatus: this.stockStatus }).subscribe({
      next: (res) => {
        this.stockRows.set(res.paged.items);
        this.stockPage.set(res.paged.page);
        this.stockTotalPages.set(res.paged.totalPages);
        this.summary.set({
          totalVariants: res.totalVariants,
          totalStock: res.totalStockQuantity,
          low: res.lowStockCount,
          out: res.outOfStockCount,
        });
      },
      error: () => this.toast.error('Không thể tải tồn kho.'),
    });
  }

  loadHistory(p: number): void {
    this.admin.getStockHistory({ page: p, pageSize: 10 }).subscribe({
      next: (res) => {
        this.historyRows.set(res.items);
        this.historyPage.set(res.page);
        this.historyTotalPages.set(res.totalPages);
      },
      error: () => this.toast.error('Không thể tải lịch sử kho.'),
    });
  }

  openImportModal(v?: InventoryVariantRowDto): void {
    this.importForm = {
      variantId: v?.variantId ?? 0,
      quantity: 10,
      importPrice: 0,
      supplier: '',
      reason: 'Nhập hàng vào kho',
    };
    this.importOpen.set(true);
  }

  submitImport(): void {
    this.admin
      .importStock({
        supplier: this.importForm.supplier || undefined,
        reason: this.importForm.reason || undefined,
        items: [
          {
            variantId: this.importForm.variantId,
            quantity: this.importForm.quantity,
            importPrice: this.importForm.importPrice || null,
          },
        ],
      })
      .subscribe({
        next: (res) => {
          this.importOpen.set(false);
          this.toast.success(`Đã nhập kho thành công (${res.receiptCode}).`);
          this.loadStock(this.stockPage());
        },
        error: (err: HttpErrorResponse) => this.toast.error((err.error as ApiErrorResponse)?.message || 'Nhập kho thất bại.'),
      });
  }

  openAuditModal(v?: InventoryVariantRowDto): void {
    this.auditForm = {
      variantId: v?.variantId ?? 0,
      actualStock: v?.stockQuantity ?? 0,
      reason: 'Kiểm kê định kỳ',
    };
    this.auditOpen.set(true);
  }

  submitAudit(): void {
    this.admin
      .auditStock({
        reason: this.auditForm.reason || undefined,
        items: [{ variantId: this.auditForm.variantId, actualStock: this.auditForm.actualStock }],
      })
      .subscribe({
        next: (res) => {
          this.auditOpen.set(false);
          this.toast.success(`Đã lưu phiếu kiểm kê ${res.auditCode} (lệch: ${res.totalDiff}).`);
          this.loadStock(this.stockPage());
        },
        error: (err: HttpErrorResponse) => this.toast.error((err.error as ApiErrorResponse)?.message || 'Kiểm kê thất bại.'),
      });
  }

  viewHistory(v: InventoryVariantRowDto): void {
    this.admin.getVariantHistory(v.variantId).subscribe({
      next: (rows) => {
        if (rows.length === 0) this.toast.info('Biến thể này chưa có lịch sử biến động.');
        else this.variantHistoryModal.set(rows);
      },
      error: () => this.toast.error('Không thể tải lịch sử biến thể.'),
    });
  }
}
