import { AuthService } from '../../core/auth/auth.service';
import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AdminCategoryDto, ApiErrorResponse } from '../../core/models/api.models';
import { Gender } from '../../core/models/enums';
import { ToastService } from '../../core/services/toast.service';
import { AdminService } from './admin.service';

const DRAFT_STORAGE_KEY = 'admin_product_form_draft_v1';

interface ProductDraft {
  name: string;
  categoryId: number | null;
  gender: Gender;
  price: number;
  salePrice: number | null;
  stockQuantity: number;
  description: string;
  imageSourceMode: 'file' | 'url';
  imageUrl: string;
  selectedSizes: string[];
  selectedColors: string[];
  selectedPairs: string[];
  savedAt: string;
}

@Component({
  selector: 'app-admin-product-form',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="product-form-page">
      <div class="form-breadcrumb">
        <a routerLink="/admin/products"><i class="bi bi-arrow-left"></i> SẢN PHẨM</a>
        <span>/</span>
        <span>{{ editId() ? 'CHỈNH SỬA' : 'THÊM MỚI' }}</span>
      </div>

      <div class="form-heading">
        <h1>{{ editId() ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm mới' }}</h1>
        <p>
          {{
            editId()
              ? 'Cập nhật thông tin chi tiết, giá bán và cấu hình biến thể sản phẩm.'
              : 'Tạo sản phẩm, tự sinh biến thể và hiển thị ngay trên cửa hàng.'
          }}
        </p>
      </div>

      <!-- Draft Restored Banner (STT 67 — Create mode only) -->
      @if (!editId() && draftRestoredAt()) {
        <div class="draft-alert">
          <div class="draft-alert-content">
            <i class="bi bi-clock-history"></i>
            <div>
              <strong>Đã khôi phục bản nháp chưa lưu</strong>
              <div class="draft-time">Lưu lúc {{ draftRestoredAt() }}</div>
            </div>
          </div>
          <button type="button" class="btn-clear-draft" (click)="clearDraft()">
            <i class="bi bi-trash3"></i> Xóa bản nháp
          </button>
        </div>
      }

      <form (ngSubmit)="onSubmit()">
        <div class="form-layout">
          <!-- LEFT COLUMN -->
          <main>
            <!-- Basic Info Card -->
            <section class="form-card">
              <div class="form-card-title">
                <i class="bi bi-person-badge"></i>
                <div>
                  <h2>Thông tin chi tiết sản phẩm</h2>
                  <p>Tên hiển thị, phân loại danh mục thời trang và đối tượng sử dụng</p>
                </div>
              </div>

              <label class="field-label">
                Tên sản phẩm <b>*</b>
                <input
                  type="text"
                  name="name"
                  maxlength="200"
                  placeholder="Ví dụ: Áo Blazer lụa tơ tằm cổ notch"
                  [(ngModel)]="name"
                  (ngModelChange)="saveDraft()"
                  required
                />
              </label>

              <div class="field-grid">
                <label class="field-label">
                  Danh mục sản phẩm <b>*</b>
                  <select
                    name="categoryId"
                    [(ngModel)]="categoryId"
                    (ngModelChange)="saveDraft()"
                    required
                  >
                    <option [ngValue]="null">-- Chọn danh mục sản phẩm --</option>
                    @for (c of categories(); track c.id) {
                      <option [ngValue]="c.id">{{ c.name }}</option>
                    }
                  </select>
                </label>

                <div class="field-label">
                  Giới tính <b>*</b>
                  <div class="gender-options">
                    <label>
                      <input
                        type="radio"
                        name="gender"
                        value="FEMALE"
                        [(ngModel)]="gender"
                        (ngModelChange)="saveDraft()"
                      />
                      Nữ
                    </label>
                    <label>
                      <input
                        type="radio"
                        name="gender"
                        value="MALE"
                        [(ngModel)]="gender"
                        (ngModelChange)="saveDraft()"
                      />
                      Nam
                    </label>
                    <label>
                      <input
                        type="radio"
                        name="gender"
                        value="UNISEX"
                        [(ngModel)]="gender"
                        (ngModelChange)="saveDraft()"
                      />
                      Unisex
                    </label>
                  </div>
                </div>
              </div>

              <label class="field-label mb-0">
                Mô tả chi tiết <b>*</b>
                <textarea
                  name="description"
                  rows="5"
                  maxlength="2000"
                  placeholder="Nhập thông số chất liệu, đường kim mũi chỉ, cấu trúc và đặc điểm sản phẩm..."
                  [(ngModel)]="description"
                  (ngModelChange)="saveDraft()"
                  required
                ></textarea>
              </label>
            </section>

            <!-- Pricing Card -->
            <section class="form-card">
              <div class="form-card-title">
                <i class="bi bi-cash-coin mint"></i>
                <div>
                  <h2>Thiết lập giá bán &amp; khuyến mãi</h2>
                  <p>Cơ cấu giá niêm yết bán lẻ và mức chiết khấu thương mại</p>
                </div>
              </div>

              <div class="field-grid">
                <label class="field-label mb-0">
                  Giá gốc / Giá niêm yết <b>*</b>
                  <div class="money-input">
                    <input
                      type="number"
                      name="price"
                      min="1000"
                      step="1000"
                      placeholder="0"
                      [(ngModel)]="price"
                      (ngModelChange)="saveDraft()"
                      required
                    />
                    <span>VNĐ</span>
                  </div>
                </label>

                <label class="field-label mb-0">
                  Giá khuyến mãi <small class="field-hint">Tùy chọn (Mặc định = Giá gốc)</small>
                  <div class="money-input">
                    <input
                      type="number"
                      name="salePrice"
                      min="0"
                      step="1000"
                      placeholder="Mặc định = giá gốc"
                      [(ngModel)]="salePrice"
                      (ngModelChange)="saveDraft()"
                    />
                    <span>VNĐ</span>
                  </div>
                </label>
              </div>

              @if (!editId()) {
                <label class="field-label mt-3 mb-0">
                  Tồn kho ban đầu mỗi SKU
                  <input
                    type="number"
                    name="stockQuantity"
                    min="0"
                    [(ngModel)]="stockQuantity"
                    (ngModelChange)="saveDraft()"
                  />
                </label>
              }
            </section>
          </main>

          <!-- RIGHT COLUMN -->
          <aside>
            <!-- Image Card -->
            <section class="form-card">
              <div class="form-card-title">
                <i class="bi bi-image"></i>
                <div>
                  <h2>Ảnh đại diện sản phẩm <b>*</b></h2>
                  <p>Chọn 1 trong 2 phương thức: tải file từ máy tính hoặc nhập URL ảnh</p>
                </div>
              </div>

              <div class="field-label">
                Phương thức ảnh <b>*</b>
                <div class="gender-options">
                  <label>
                    <input
                      type="radio"
                      name="imageSourceMode"
                      value="file"
                      [(ngModel)]="imageSourceMode"
                      (ngModelChange)="saveDraft()"
                    />
                    Gửi file
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="imageSourceMode"
                      value="url"
                      [(ngModel)]="imageSourceMode"
                      (ngModelChange)="saveDraft()"
                    />
                    Gửi URL
                  </label>
                </div>
              </div>

              @if (imageSourceMode === 'file') {
                <label class="field-label">
                  Tải ảnh từ máy tính <small class="field-hint">JPG, PNG, WEBP (tối đa 10MB)</small>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    (change)="onFileSelected($event)"
                  />
                </label>
              } @else {
                <label class="field-label">
                  URL ảnh sản phẩm <b>*</b>
                  <input
                    type="url"
                    name="imageUrl"
                    placeholder="https://..."
                    [(ngModel)]="imageUrl"
                    (ngModelChange)="saveDraft()"
                  />
                </label>
              }

              <div class="image-preview">
                @if (previewUrl() || imageUrl) {
                  <img [src]="previewUrl() || imageUrl" alt="Xem trước ảnh sản phẩm" />
                } @else {
                  <i class="bi bi-image"></i>
                  <span>Chưa có ảnh được chọn</span>
                }
              </div>
            </section>

            <!-- Variant Matrix Card -->
            <section class="form-card">
              <div class="form-card-title">
                <i class="bi bi-sliders mint"></i>
                <div>
                  <h2>Biến thể</h2>
                  <p>Chọn nhiều size và màu rồi đánh dấu ma trận biến thể</p>
                </div>
              </div>

              <div class="field-label">
                Size <b>*</b>
                <div class="choice-list">
                  @for (s of sizes(); track s) {
                    <label>
                      <input
                        type="checkbox"
                        [checked]="selectedSizes().has(s)"
                        (change)="toggleSizeChip(s)"
                      />
                      <span>{{ s }}</span>
                    </label>
                  }
                </div>
              </div>

              <div class="field-label">
                Màu sắc <b>*</b>
                <div class="choice-list">
                  @for (c of colors(); track c) {
                    <label>
                      <input
                        type="checkbox"
                        [checked]="selectedColors().has(c)"
                        (change)="toggleColorChip(c)"
                      />
                      <span>{{ c }}</span>
                    </label>
                  }
                </div>
              </div>

              <!-- Matrix Table -->
              <div class="variant-matrix-wrapper">
                <div class="matrix-header-bar mb-2">
                  <span class="fw-bold text-dark" style="font-size: 0.78rem">
                    <i class="bi bi-grid-3x3-gap-fill text-primary me-1"></i> Bảng biến thể (Size ×
                    Màu) <b>*</b>
                  </span>
                  <button type="button" class="btn-toggle-all-matrix" (click)="toggleAllMatrix()">
                    <i class="bi bi-check2-all"></i> Chọn/Bỏ tất cả
                  </button>
                </div>

                @if (activeSizeList().length > 0 && activeColorList().length > 0) {
                  <div class="variant-matrix-scroll">
                    <table class="variant-matrix-table">
                      <thead>
                        <tr>
                          <th>Màu Size</th>
                          @for (s of activeSizeList(); track s) {
                            <th>{{ s }}</th>
                          }
                        </tr>
                      </thead>
                      <tbody>
                        @for (c of activeColorList(); track c) {
                          <tr>
                            <th>{{ c }}</th>
                            @for (s of activeSizeList(); track s) {
                              <td>
                                <label class="variant-cell-label">
                                  <input
                                    type="checkbox"
                                    [checked]="isPairSelected(s, c)"
                                    (change)="togglePair(s, c)"
                                  />
                                </label>
                              </td>
                            }
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                } @else {
                  <div class="text-muted small text-center py-3 border rounded bg-light">
                    Chọn ít nhất 1 Size và 1 Màu sắc ở trên để hiển thị ma trận biến thể.
                  </div>
                }

                <div class="variant-count mt-2">
                  <i class="bi bi-check-circle-fill me-1 text-success"></i>
                  Sẽ tạo <b>{{ selectedPairs().size }}</b>/{{ totalMatrixCells() }} biến thể
                </div>
              </div>

              <!-- Existing Variants in Edit Mode -->
              @if (editId() && existingVariants().length > 0) {
                <div class="mt-4 pt-3 border-top">
                  <div
                    style="font-size: 0.8rem; font-weight: 700; color: #374151; margin-bottom: 8px"
                  >
                    <i class="bi bi-list-check me-1 text-primary"></i> Biến thể hiện có trong CSDL:
                  </div>
                  <div
                    style="max-height: 200px; overflow-y: auto; border: 1px solid #e5e7eb; border-radius: 8px; font-size: 0.73rem"
                  >
                    <table style="width: 100%; border-collapse: collapse; text-align: left">
                      <thead
                        style="background: #f9fafb; border-bottom: 1px solid #e5e7eb; position: sticky; top: 0"
                      >
                        <tr>
                          <th style="padding: 6px 8px">SKU</th>
                          <th style="padding: 6px 8px">Size</th>
                          <th style="padding: 6px 8px">Màu</th>
                          <th style="padding: 6px 8px; text-align: center">Tồn</th>
                          <th style="padding: 6px 8px; text-align: right">Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (v of existingVariants(); track v.id) {
                          <tr style="border-bottom: 1px solid #f3f4f6">
                            <td style="padding: 6px 8px; font-weight: 600">{{ v.sku }}</td>
                            <td style="padding: 6px 8px">{{ v.size }}</td>
                            <td style="padding: 6px 8px">{{ v.color }}</td>
                            <td style="padding: 6px 8px; text-align: center">
                              {{ v.stockQuantity }}
                            </td>
                            <td style="padding: 6px 8px; text-align: right">
                              <span
                                class="badge"
                                [class.bg-success-subtle]="v.status === 'ACTIVE'"
                                [class.text-success]="v.status === 'ACTIVE'"
                                [class.bg-secondary-subtle]="v.status !== 'ACTIVE'"
                                [class.text-secondary]="v.status !== 'ACTIVE'"
                              >
                                {{ v.status === 'ACTIVE' ? 'Hoạt động' : 'Tạm dừng' }}
                              </span>
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </div>
              }
            </section>
          </aside>
        </div>

        <!-- Form Footer -->
        <div class="form-footer">
          <a routerLink="/admin/products"
            ><i class="bi bi-arrow-left me-1"></i> Quay lại danh sách sản phẩm</a
          >
          <div>
            <a routerLink="/admin/products" class="btn form-cancel">Hủy thay đổi</a>
            <button
              type="submit"
              class="btn catalog-primary"
              [disabled]="saving() || !isFormValid()"
            >
              <i class="bi bi-save me-1"></i>
              @if (saving()) {
                Đang lưu...
              } @else {
                {{ editId() ? 'Cập nhật sản phẩm' : 'Lưu sản phẩm mới' }}
              }
            </button>
          </div>
        </div>
      </form>
    </div>
  `,
})
export class AdminProductFormComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private get draftKey() {
    return DRAFT_STORAGE_KEY + '_' + this.auth.currentUser()?.accountId;
  }
  private readonly platformId = inject(PLATFORM_ID);

  readonly editId = signal<number | null>(null);
  readonly categories = signal<AdminCategoryDto[]>([]);
  readonly sizes = signal<string[]>(['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', 'FREESIZE']);
  readonly colors = signal<string[]>([
    'Đen',
    'Trắng',
    'Be',
    'Xám',
    'Xanh navy',
    'Xanh nhạt',
    'Kem',
    'Camel',
    'Xanh denim',
    'Nâu',
  ]);
  readonly selectedSizes = signal<Set<string>>(new Set(['M', 'L']));
  readonly selectedColors = signal<Set<string>>(new Set(['Đen']));
  readonly selectedPairs = signal<Set<string>>(new Set(['M___ĐEN', 'L___ĐEN']));
  readonly existingVariants = signal<any[]>([]);
  readonly previewUrl = signal<string | null>(null);
  readonly saving = signal(false);
  readonly draftRestoredAt = signal<string | null>(null);

  readonly activeSizeList = computed(() => Array.from(this.selectedSizes()));
  readonly activeColorList = computed(() => Array.from(this.selectedColors()));
  readonly totalMatrixCells = computed(
    () => this.activeSizeList().length * this.activeColorList().length,
  );

  name = '';
  categoryId: number | null = null;
  gender: Gender = 'FEMALE';
  price = 500000;
  salePrice: number | null = null;
  stockQuantity = 10;
  description = '';
  imageSourceMode: 'file' | 'url' = 'file';
  imageUrl = '';
  private selectedFile: File | null = null;

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    const id = idParam ? Number(idParam) : null;
    this.editId.set(id);

    this.admin.getProductFormMeta(id ? 'edit' : 'create').subscribe({
      next: (meta) => {
        this.categories.set(meta.categories);
        if (meta.standardSizes?.length) this.sizes.set(meta.standardSizes);
        if (meta.standardColors?.length) this.colors.set(meta.standardColors);
      },
      error: () => {},
    });

    if (id) {
      this.admin.getProductForEdit(id).subscribe({
        next: (p) => {
          this.name = p.name;
          this.categoryId = p.categoryId;
          this.gender = p.gender;
          this.price = p.price;
          this.salePrice = p.salePrice;
          this.description = p.description || '';
          this.imageUrl = p.imageUrl || '';
          this.imageSourceMode = this.imageUrl ? 'url' : 'file';
          this.existingVariants.set(p.variants || []);

          const pairSet = new Set<string>();
          const sizeSet = new Set<string>();
          const colorSet = new Set<string>();
          for (const v of p.variants || []) {
            if (v.status === 'ACTIVE') {
              pairSet.add(this.pairKey(v.size, v.color));
              sizeSet.add(v.size);
              colorSet.add(
                this.colors().find((c) => c.toUpperCase() === v.color.toUpperCase()) ?? v.color,
              );
            }
          }
          if (sizeSet.size > 0) this.selectedSizes.set(sizeSet);
          if (colorSet.size > 0) this.selectedColors.set(colorSet);
          this.selectedPairs.set(pairSet);
        },
        error: () => this.toast.error('Không tìm thấy sản phẩm.'),
      });
    } else {
      this.restoreDraftIfAvailable();
    }
  }

  isFormValid(): boolean {
    return Boolean(
      this.name.trim() &&
      this.categoryId &&
      this.description.trim() &&
      this.price > 0 &&
      this.selectedPairs().size > 0,
    );
  }

  pairKey(size: string, color: string): string {
    return `${size.trim().toUpperCase()}___${color.trim().toUpperCase()}`;
  }

  isPairSelected(size: string, color: string): boolean {
    return this.selectedPairs().has(this.pairKey(size, color));
  }

  toggleSizeChip(size: string): void {
    const nextSizes = new Set(this.selectedSizes());
    const nextPairs = new Set(this.selectedPairs());
    if (nextSizes.has(size)) {
      nextSizes.delete(size);
      for (const c of this.selectedColors()) nextPairs.delete(this.pairKey(size, c));
    } else {
      nextSizes.add(size);
      for (const c of this.selectedColors()) nextPairs.add(this.pairKey(size, c));
    }
    this.selectedSizes.set(nextSizes);
    this.selectedPairs.set(nextPairs);
    this.saveDraft();
  }

  toggleColorChip(color: string): void {
    const nextColors = new Set(this.selectedColors());
    const nextPairs = new Set(this.selectedPairs());
    if (nextColors.has(color)) {
      nextColors.delete(color);
      for (const s of this.selectedSizes()) nextPairs.delete(this.pairKey(s, color));
    } else {
      nextColors.add(color);
      for (const s of this.selectedSizes()) nextPairs.add(this.pairKey(s, color));
    }
    this.selectedColors.set(nextColors);
    this.selectedPairs.set(nextPairs);
    this.saveDraft();
  }

  togglePair(size: string, color: string): void {
    const key = this.pairKey(size, color);
    const next = new Set(this.selectedPairs());
    if (next.has(key)) next.delete(key);
    else next.add(key);
    this.selectedPairs.set(next);
    this.saveDraft();
  }

  toggleAllMatrix(): void {
    const sizes = this.activeSizeList();
    const colors = this.activeColorList();
    const total = sizes.length * colors.length;
    if (this.selectedPairs().size === total) {
      this.selectedPairs.set(new Set());
    } else {
      const next = new Set<string>();
      for (const s of sizes) {
        for (const c of colors) next.add(this.pairKey(s, c));
      }
      this.selectedPairs.set(next);
    }
    this.saveDraft();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.selectedFile = file;
    if (file) {
      const reader = new FileReader();
      reader.onload = () => this.previewUrl.set(String(reader.result));
      reader.readAsDataURL(file);
    }
  }

  saveDraft(): void {
    if (this.editId() || !isPlatformBrowser(this.platformId)) return;
    try {
      const draft: ProductDraft = {
        name: this.name,
        categoryId: this.categoryId,
        gender: this.gender,
        price: this.price,
        salePrice: this.salePrice,
        stockQuantity: this.stockQuantity,
        description: this.description,
        imageSourceMode: this.imageSourceMode,
        imageUrl: this.imageUrl,
        selectedSizes: Array.from(this.selectedSizes()),
        selectedColors: Array.from(this.selectedColors()),
        selectedPairs: Array.from(this.selectedPairs()),
        savedAt: new Date().toLocaleString('vi-VN'),
      };
      localStorage.setItem(this.draftKey, JSON.stringify(draft));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  private restoreDraftIfAvailable(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const raw = localStorage.getItem(this.draftKey);
      if (!raw) return;
      const draft = JSON.parse(raw) as ProductDraft;
      if (!draft || (!draft.name && !draft.description && !draft.categoryId)) return;
      this.name = draft.name || '';
      this.categoryId = draft.categoryId ?? null;
      this.gender = draft.gender || 'FEMALE';
      this.price = draft.price ?? 500000;
      this.salePrice = draft.salePrice ?? null;
      this.stockQuantity = draft.stockQuantity ?? 10;
      this.description = draft.description || '';
      this.imageSourceMode = draft.imageSourceMode || 'file';
      this.imageUrl = draft.imageUrl || '';
      if (Array.isArray(draft.selectedSizes)) this.selectedSizes.set(new Set(draft.selectedSizes));
      if (Array.isArray(draft.selectedColors))
        this.selectedColors.set(new Set(draft.selectedColors));
      if (Array.isArray(draft.selectedPairs)) this.selectedPairs.set(new Set(draft.selectedPairs));
      this.draftRestoredAt.set(draft.savedAt || 'phiên trước');
    } catch {
      // Ignore corrupted draft
    }
  }

  clearDraft(): void {
    if (isPlatformBrowser(this.platformId)) {
      try {
        localStorage.removeItem(this.draftKey);
      } catch {}
    }
    this.draftRestoredAt.set(null);
    this.name = '';
    this.categoryId = null;
    this.gender = 'FEMALE';
    this.price = 500000;
    this.salePrice = null;
    this.stockQuantity = 10;
    this.description = '';
    this.imageSourceMode = 'file';
    this.imageUrl = '';
    this.previewUrl.set(null);
    this.selectedFile = null;
    this.selectedSizes.set(new Set(['M', 'L']));
    this.selectedColors.set(new Set(['Đen']));
    this.selectedPairs.set(new Set(['M___ĐEN', 'L___ĐEN']));
    this.toast.info('Đã xóa bản nháp sản phẩm.');
  }

  onSubmit(): void {
    if (this.saving()) return;
    if (
      !this.editId() &&
      !(this.imageSourceMode === 'file' ? this.selectedFile : this.imageUrl.trim())
    ) {
      this.toast.warning(
        'Vui lòng chọn ảnh sản phẩm. Nếu đã khôi phục bản nháp, hãy chọn lại tệp ảnh.',
      );
      return;
    }
    if (!this.name.trim() || !this.categoryId || !this.description.trim()) {
      this.toast.warning('Vui lòng nhập đầy đủ tên, danh mục và mô tả.');
      return;
    }
    if (this.price <= 0 || this.price % 1000 !== 0) {
      this.toast.warning('Giá gốc phải > 0 và chia hết cho 1.000đ.');
      return;
    }
    if (
      this.salePrice !== null &&
      (this.salePrice < 0 || this.salePrice > this.price || this.salePrice % 1000 !== 0)
    ) {
      this.toast.warning('Giá sale phải >= 0, <= giá gốc và chia hết cho 1.000đ.');
      return;
    }
    if (this.selectedPairs().size === 0) {
      this.toast.warning('Vui lòng chọn ít nhất 1 biến thể Size × Màu.');
      return;
    }

    const fd = new FormData();
    fd.append('name', this.name.trim());
    fd.append('categoryId', String(this.categoryId));
    fd.append('gender', this.gender);
    fd.append('price', String(this.price));
    if (this.salePrice !== null) fd.append('salePrice', String(this.salePrice));
    fd.append('description', this.description.trim());
    if (this.imageSourceMode === 'url' && this.imageUrl.trim()) {
      fd.append('imageUrl', this.imageUrl.trim());
    }
    if (this.imageSourceMode === 'file' && this.selectedFile) {
      fd.append('image', this.selectedFile);
    }
    if (!this.editId()) fd.append('stockQuantity', String(Math.max(0, this.stockQuantity)));

    const usedSizes = new Set<string>();
    const usedColors = new Set<string>();
    for (const key of this.selectedPairs()) {
      const [s, c] = key.split('___');
      usedSizes.add(s);
      usedColors.add(c);
      fd.append('selectedVariants', key);
    }
    for (const s of usedSizes) fd.append('sizes', s);
    for (const c of usedColors) fd.append('colors', c);

    this.saving.set(true);
    const id = this.editId();
    const req$ = id ? this.admin.updateProduct(id, fd) : this.admin.createProduct(fd);
    req$.subscribe({
      next: () => {
        this.saving.set(false);
        if (!id && isPlatformBrowser(this.platformId)) {
          try {
            localStorage.removeItem(this.draftKey);
          } catch {}
        }
        this.toast.success(id ? 'Đã cập nhật sản phẩm.' : 'Đã tạo sản phẩm mới.');
        void this.router.navigate(['/admin/products']);
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Lưu sản phẩm thất bại.');
      },
    });
  }
}
