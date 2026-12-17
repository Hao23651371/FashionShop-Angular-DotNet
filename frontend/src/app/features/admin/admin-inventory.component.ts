import { finalize } from 'rxjs';
import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  AdminCategoryDto,
  ApiErrorResponse,
  InventoryVariantRowDto,
  StockHistoryItemDto,
} from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';
import { PaginationComponent } from '../../shared/components/pagination.component';
import { AdminService } from './admin.service';

interface ImportLineItem {
  variantId: number;
  label: string;
  currentStock: number;
  quantity: number;
  importPrice: number;
}

interface AuditLineItem {
  variantId: number;
  label: string;
  systemStock: number;
  actualStock: number;
  itemReason: string;
}

@Component({
  selector: 'app-admin-inventory',
  standalone: true,
  imports: [FormsModule, DatePipe, DecimalPipe, PaginationComponent],
  templateUrl: './admin-inventory.component.html',
  styleUrl: './admin-inventory.component.css',
})
export class AdminInventoryComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);

  readonly tab = signal<'stock' | 'history'>('stock');
  readonly categories = signal<AdminCategoryDto[]>([]);
  readonly stockRows = signal<InventoryVariantRowDto[]>([]);
  readonly stockPage = signal(1);
  readonly stockTotalPages = signal(1);
  readonly stockTotalItems = signal(0);
  readonly summary = signal({
    totalVariants: 0,
    totalStock: 0,
    low: 0,
    out: 0,
    available: 0,
    value: 0,
  });
  readonly selectedVariantIds = signal<Set<number>>(new Set());

  readonly historyRows = signal<StockHistoryItemDto[]>([]);
  readonly historyPage = signal(1);
  readonly historyTotalPages = signal(1);
  readonly historyTotalItems = signal(0);
  readonly variantHistoryModal = signal<StockHistoryItemDto[]>([]);
  readonly variantHistoryTitle = signal('');

  keyword = '';
  categoryId: number | null = null;
  stockStatus = 'ALL';

  historyKeyword = '';
  historyPerformer = '';
  historyStartDate = '';
  historyEndDate = '';
  historyType = 'ALL';

  readonly importOpen = signal(false);
  importMeta = { supplier: '', reason: 'Nhập hàng vào kho' };
  readonly importLines = signal<ImportLineItem[]>([]);

  readonly auditOpen = signal(false);
  auditReason = 'Kiểm kê định kỳ';
  readonly auditLines = signal<AuditLineItem[]>([]);

  readonly totalImportValue = computed(() =>
    this.importLines().reduce(
      (acc, l) => acc + (Number(l.quantity) || 0) * (Number(l.importPrice) || 0),
      0,
    ),
  );

  readonly totalAuditDiff = computed(() =>
    this.auditLines().reduce((acc, l) => acc + ((Number(l.actualStock) || 0) - l.systemStock), 0),
  );

  ngOnInit(): void {
    this.admin.getCategories({ page: 1, pageSize: 100 }).subscribe({
      next: (res) => this.categories.set(res.paged.items),
      error: () => {},
    });
    this.loadStock(1);
    this.loadHistory(1);
  }

  switchTab(t: 'stock' | 'history'): void {
    this.tab.set(t);
    if (t === 'history') this.loadHistory(1);
    else this.loadStock(1);
  }

  resetStockFilters(): void {
    this.keyword = '';
    this.categoryId = null;
    this.stockStatus = 'ALL';
    this.loadStock(1);
  }

  resetHistoryFilters(): void {
    this.historyKeyword = '';
    this.historyPerformer = '';
    this.historyStartDate = '';
    this.historyEndDate = '';
    this.historyType = 'ALL';
    this.loadHistory(1);
  }

  loadStock(p: number): void {
    this.admin
      .getInventory({
        page: p,
        pageSize: 10,
        keyword: this.keyword,
        categoryId: this.categoryId,
        stockStatus: this.stockStatus,
      })
      .subscribe({
        next: (res) => {
          this.stockRows.set(res.paged.items);
          this.stockPage.set(res.paged.page);
          this.stockTotalPages.set(res.paged.totalPages);
          this.stockTotalItems.set(res.paged.totalItems);
          this.summary.set({
            totalVariants: res.totalVariants,
            totalStock: res.totalStockQuantity,
            low: res.lowStockCount,
            out: res.outOfStockCount,
            available: res.availableCount,
            value: res.inventoryValue,
          });
          this.selectedVariantIds.set(new Set());
        },
        error: () => this.toast.error('Không thể tải tồn kho.'),
      });
  }

  loadHistory(p: number): void {
    if (
      this.historyStartDate &&
      this.historyEndDate &&
      this.historyStartDate > this.historyEndDate
    ) {
      this.toast.warning('Khoảng ngày không hợp lệ.');
      return;
    }
    this.admin
      .getStockHistory({
        page: p,
        pageSize: 10,
        keyword: this.historyKeyword,
        performer: this.historyPerformer.trim() || undefined,
        startDate: this.historyStartDate || undefined,
        endDate: this.historyEndDate || undefined,
        movementType: this.historyType,
      })
      .subscribe({
        next: (res) => {
          this.historyRows.set(res.items);
          this.historyPage.set(res.page);
          this.historyTotalPages.set(res.totalPages);
          this.historyTotalItems.set(res.totalItems);
        },
        error: () => this.toast.error('Không thể tải lịch sử kho.'),
      });
  }

  isAllPageSelected(): boolean {
    const rows = this.stockRows();
    return rows.length > 0 && rows.every((r) => this.selectedVariantIds().has(r.variantId));
  }

  toggleSelectAllPage(): void {
    if (this.isAllPageSelected()) {
      this.selectedVariantIds.set(new Set());
    } else {
      this.selectedVariantIds.set(new Set(this.stockRows().map((r) => r.variantId)));
    }
  }

  toggleVariantSelect(id: number): void {
    const next = new Set(this.selectedVariantIds());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.selectedVariantIds.set(next);
  }

  clearSelection(): void {
    this.selectedVariantIds.set(new Set());
  }

  openImportModal(v?: InventoryVariantRowDto): void {
    const target = v ?? this.stockRows()[0];
    this.importMeta = { supplier: '', reason: 'Nhập hàng vào kho' };
    this.importLines.set(
      target
        ? [
            {
              variantId: target.variantId,
              label: `${target.sku} — ${target.productName}`,
              currentStock: target.stockQuantity,
              quantity: 10,
              importPrice: 0,
            },
          ]
        : [],
    );
    this.importOpen.set(true);
  }

  openBulkImport(): void {
    const ids = this.selectedVariantIds();
    const lines = this.stockRows()
      .filter((r) => ids.has(r.variantId))
      .map((r) => ({
        variantId: r.variantId,
        label: `${r.sku} — ${r.productName}`,
        currentStock: r.stockQuantity,
        quantity: 10,
        importPrice: 0,
      }));
    this.importMeta = { supplier: '', reason: 'Nhập hàng loạt vào kho' };
    this.importLines.set(lines);
    this.importOpen.set(true);
  }

  addImportLine(): void {
    const first = this.stockRows()[0];
    if (!first) return;
    this.importLines.update((list) => [
      ...list,
      {
        variantId: first.variantId,
        label: `${first.sku} — ${first.productName}`,
        currentStock: first.stockQuantity,
        quantity: 10,
        importPrice: 0,
      },
    ]);
  }

  removeImportLine(idx: number): void {
    this.importLines.update((list) => list.filter((_, i) => i !== idx));
  }

  onImportVariantChange(idx: number, variantId: number): void {
    const found = this.stockRows().find((r) => r.variantId === variantId);
    if (!found) return;
    this.importLines.update((list) =>
      list.map((line, i) =>
        i === idx
          ? { ...line, variantId: found.variantId, currentStock: found.stockQuantity }
          : line,
      ),
    );
  }

  refreshImport() {
    this.importLines.update((rows) => [...rows]);
  }
  refreshAudit() {
    this.auditLines.update((rows) => [...rows]);
  }
  readonly saving = signal(false);
  submitImport(): void {
    if (this.saving()) return;
    const items = this.importLines();
    if (
      !items.length ||
      !items.every(
        (x) =>
          x.variantId > 0 &&
          x.quantity > 0 &&
          Number.isInteger(x.quantity) &&
          (x.importPrice == null || x.importPrice >= 0),
      )
    ) {
      this.toast.warning('Kiểm tra lại SKU và số lượng trên phiếu.');
      return;
    }
    if (new Set(items.map((x) => x.variantId)).size !== items.length) {
      this.toast.warning('Mỗi SKU chỉ được xuất hiện một lần trên phiếu.');
      return;
    }
    this.saving.set(true);
    this.admin
      .importStock({
        supplier: this.importMeta.supplier || undefined,
        reason: this.importMeta.reason || undefined,
        items: items.map((l) => ({
          variantId: l.variantId,
          quantity: l.quantity,
          importPrice: l.importPrice ?? null,
        })),
      })
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (res) => {
          this.importOpen.set(false);
          this.toast.success(`Đã nhập kho thành công (${res.receiptCode}).`);
          this.loadStock(this.stockPage());
          this.loadHistory(1);
        },
        error: (err: HttpErrorResponse) =>
          this.toast.error((err.error as ApiErrorResponse)?.message || 'Nhập kho thất bại.'),
      });
  }

  openAuditModal(v?: InventoryVariantRowDto): void {
    const target = v ?? this.stockRows()[0];
    this.auditReason = 'Kiểm kê định kỳ';
    this.auditLines.set(
      target
        ? [
            {
              variantId: target.variantId,
              label: `${target.sku} — ${target.productName}`,
              systemStock: target.stockQuantity,
              actualStock: target.stockQuantity,
              itemReason: '',
            },
          ]
        : [],
    );
    this.auditOpen.set(true);
  }

  openBulkAudit(): void {
    const ids = this.selectedVariantIds();
    const lines = this.stockRows()
      .filter((r) => ids.has(r.variantId))
      .map((r) => ({
        variantId: r.variantId,
        label: `${r.sku} — ${r.productName}`,
        systemStock: r.stockQuantity,
        actualStock: r.stockQuantity,
        itemReason: '',
      }));
    this.auditReason = 'Kiểm kê hàng loạt';
    this.auditLines.set(lines);
    this.auditOpen.set(true);
  }

  addAuditLine(): void {
    const first = this.stockRows()[0];
    if (!first) return;
    this.auditLines.update((list) => [
      ...list,
      {
        variantId: first.variantId,
        label: `${first.sku} — ${first.productName}`,
        systemStock: first.stockQuantity,
        actualStock: first.stockQuantity,
        itemReason: '',
      },
    ]);
  }

  removeAuditLine(idx: number): void {
    this.auditLines.update((list) => list.filter((_, i) => i !== idx));
  }

  onAuditVariantChange(idx: number, variantId: number): void {
    const found = this.stockRows().find((r) => r.variantId === variantId);
    if (!found) return;
    this.auditLines.update((list) =>
      list.map((line, i) =>
        i === idx
          ? {
              ...line,
              variantId: found.variantId,
              systemStock: found.stockQuantity,
              actualStock: found.stockQuantity,
            }
          : line,
      ),
    );
  }

  submitAudit(): void {
    if (this.saving()) return;
    const items = this.auditLines();
    if (
      !items.length ||
      !items.every((x) => x.variantId > 0 && Number.isInteger(x.actualStock) && x.actualStock >= 0)
    ) {
      this.toast.warning('Kiểm tra lại SKU và số lượng trên phiếu.');
      return;
    }
    if (new Set(items.map((x) => x.variantId)).size !== items.length) {
      this.toast.warning('Mỗi SKU chỉ được xuất hiện một lần trên phiếu.');
      return;
    }
    this.saving.set(true);
    this.admin
      .auditStock({
        reason: this.auditReason || undefined,
        items: items.map((l) => ({
          variantId: l.variantId,
          actualStock: l.actualStock,
          itemReason: l.itemReason || undefined,
        })),
      })
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (res) => {
          this.auditOpen.set(false);
          this.toast.success(
            `Đã lưu phiếu kiểm kê ${res.auditCode} (chênh lệch: ${res.totalDiff}).`,
          );
          this.loadStock(this.stockPage());
          this.loadHistory(1);
        },
        error: (err: HttpErrorResponse) =>
          this.toast.error((err.error as ApiErrorResponse)?.message || 'Kiểm kê thất bại.'),
      });
  }

  viewHistory(v: InventoryVariantRowDto): void {
    this.variantHistoryTitle.set(v.sku || '#' + v.variantId);
    this.admin.getVariantHistory(v.variantId).subscribe({
      next: (rows) => {
        if (rows.length === 0) this.toast.info('Biến thể này chưa có lịch sử biến động.');
        else this.variantHistoryModal.set(rows);
      },
      error: () => this.toast.error('Không thể tải lịch sử biến thể.'),
    });
  }

  movementLabel(type: string): string {
    switch (type) {
      case 'IMPORT':
        return 'Nhập kho';
      case 'ADJUSTMENT':
        return 'Kiểm kê';
      case 'SALE':
        return 'Xuất bán';
      case 'CANCELLED_ORDER':
        return 'Hoàn hủy';
      default:
        return type;
    }
  }

  movementBadgeClass(type: string): string {
    switch (type) {
      case 'IMPORT':
        return 'badge-import';
      case 'ADJUSTMENT':
        return 'badge-adjust';
      case 'SALE':
        return 'badge-sale';
      default:
        return 'badge-cancel';
    }
  }
}
