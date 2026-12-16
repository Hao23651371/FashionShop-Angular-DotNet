import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AdminCategoryDto, ApiErrorResponse } from '../../core/models/api.models';
import { Gender } from '../../core/models/enums';
import { ToastService } from '../../core/services/toast.service';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-product-form',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="d-flex justify-content-between align-items-center mb-4">
      <h1 class="h4 fw-bold mb-0">{{ editId() ? 'Chỉnh sửa sản phẩm #' + editId() : 'Thêm sản phẩm mới' }}</h1>
      <a routerLink="/admin/products" class="btn btn-outline-secondary btn-sm">Quay lại</a>
    </div>

    <form (ngSubmit)="onSubmit()">
      <div class="row g-4">
        <div class="col-lg-7">
          <div class="custom-card p-4 mb-4">
            <h2 class="h6 fw-bold mb-3">Thông tin cơ bản</h2>
            <div class="mb-3">
              <label class="form-label small fw-semibold">Tên sản phẩm</label>
              <input type="text" name="name" class="form-control" maxlength="200" [(ngModel)]="name" required />
            </div>
            <div class="row g-3 mb-3">
              <div class="col-md-6">
                <label class="form-label small fw-semibold">Danh mục</label>
                <select name="categoryId" class="form-select" [(ngModel)]="categoryId" required>
                  <option [ngValue]="null">-- Chọn danh mục --</option>
                  @for (c of categories(); track c.id) {
                    <option [ngValue]="c.id">{{ c.name }} ({{ c.status }})</option>
                  }
                </select>
              </div>
              <div class="col-md-6">
                <label class="form-label small fw-semibold">Giới tính</label>
                <select name="gender" class="form-select" [(ngModel)]="gender">
                  <option value="UNISEX">Unisex</option>
                  <option value="MALE">Nam</option>
                  <option value="FEMALE">Nữ</option>
                </select>
              </div>
            </div>
            <div class="row g-3 mb-3">
              <div class="col-md-4">
                <label class="form-label small fw-semibold">Giá gốc (bước 1.000đ)</label>
                <input type="number" name="price" class="form-control" step="1000" min="1000" [(ngModel)]="price" required />
              </div>
              <div class="col-md-4">
                <label class="form-label small fw-semibold">Giá sale (bỏ trống = không giảm)</label>
                <input type="number" name="salePrice" class="form-control" step="1000" min="0" [(ngModel)]="salePrice" />
              </div>
              @if (!editId()) {
                <div class="col-md-4">
                  <label class="form-label small fw-semibold">Tồn kho ban đầu / SKU</label>
                  <input type="number" name="stockQuantity" class="form-control" min="0" [(ngModel)]="stockQuantity" />
                </div>
              }
            </div>
            <div>
              <label class="form-label small fw-semibold">Mô tả chi tiết</label>
              <textarea name="description" rows="4" class="form-control" [(ngModel)]="description" required></textarea>
            </div>
          </div>

          <!-- Size x Color Matrix -->
          <div class="custom-card p-4">
            <h2 class="h6 fw-bold mb-2">Ma trận Biến thể (Size × Màu sắc)</h2>
            <p class="small text-muted mb-3">
              Chọn các cặp Size–Màu để sinh SKU tự động (<code>PRD-xxxxx-xxx</code>). Khi sửa, cặp cũ giữ nguyên SKU và tồn kho.
            </p>
            <div class="table-responsive">
              <table class="table table-bordered table-sm text-center align-middle small mb-0">
                <thead class="table-light">
                  <tr>
                    <th>Màu \ Size</th>
                    @for (s of sizes(); track s) {
                      <th>{{ s }}</th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (c of colors(); track c) {
                    <tr>
                      <td class="fw-semibold text-start">{{ c }}</td>
                      @for (s of sizes(); track s) {
                        <td>
                          <input
                            type="checkbox"
                            class="form-check-input"
                            [checked]="isPairSelected(s, c)"
                            (change)="togglePair(s, c)"
                          />
                        </td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <div class="small text-muted mt-2">Đã chọn: <strong>{{ selectedPairs().size }}</strong> biến thể</div>
          </div>
        </div>

        <!-- Image Panel -->
        <div class="col-lg-5">
          <div class="custom-card p-4">
            <h2 class="h6 fw-bold mb-3">Hình ảnh sản phẩm (Cloudinary / URL)</h2>
            <div class="mb-3">
              <label class="form-label small fw-semibold">Tải ảnh từ máy (ưu tiên)</label>
              <input type="file" accept="image/*" class="form-control form-control-sm" (change)="onFileSelected($event)" />
            </div>
            <div class="mb-3">
              <label class="form-label small fw-semibold">Hoặc dán URL ảnh</label>
              <input type="url" name="imageUrl" class="form-control form-control-sm" [(ngModel)]="imageUrl" placeholder="https://..." />
            </div>
            @if (previewUrl() || imageUrl) {
              <div class="border rounded-3 overflow-hidden bg-light text-center p-2 mb-3">
                <img [src]="previewUrl() || imageUrl" alt="Preview" class="img-fluid rounded" style="max-height: 260px" />
              </div>
            }
            <button type="submit" class="btn btn-dark w-100 py-2" [disabled]="saving()">
              @if (saving()) { Đang lưu sản phẩm... } @else { {{ editId() ? 'Cập nhật sản phẩm' : 'Tạo sản phẩm mới' }} }
            </button>
          </div>
        </div>
      </div>
    </form>
  `,
})
export class AdminProductFormComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);

  readonly editId = signal<number | null>(null);
  readonly categories = signal<AdminCategoryDto[]>([]);
  readonly sizes = signal<string[]>(['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', 'FREESIZE']);
  readonly colors = signal<string[]>(['Đen', 'Trắng', 'Be', 'Xám', 'Xanh navy', 'Xanh nhạt', 'Kem', 'Camel', 'Xanh denim', 'Nâu']);
  readonly selectedPairs = signal<Set<string>>(new Set(['M___ĐEN']));
  readonly previewUrl = signal<string | null>(null);
  readonly saving = signal(false);

  name = '';
  categoryId: number | null = null;
  gender: Gender = 'UNISEX';
  price = 500000;
  salePrice: number | null = null;
  stockQuantity = 10;
  description = '';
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
          const set = new Set<string>();
          for (const v of p.variants || []) {
            if (v.status === 'ACTIVE' || v.inStock) {
              set.add(this.pairKey(v.size, v.color));
            }
          }
          this.selectedPairs.set(set);
        },
        error: () => this.toast.error('Không tìm thấy sản phẩm.'),
      });
    }
  }

  pairKey(size: string, color: string): string {
    return `${size.trim().toUpperCase()}___${color.trim().toUpperCase()}`;
  }

  isPairSelected(size: string, color: string): boolean {
    return this.selectedPairs().has(this.pairKey(size, color));
  }

  togglePair(size: string, color: string): void {
    const key = this.pairKey(size, color);
    const next = new Set(this.selectedPairs());
    if (next.has(key)) next.delete(key);
    else next.add(key);
    this.selectedPairs.set(next);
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

  onSubmit(): void {
    if (!this.name.trim() || !this.categoryId || !this.description.trim()) {
      this.toast.warning('Vui lòng nhập đầy đủ tên, danh mục và mô tả.');
      return;
    }
    if (this.price <= 0 || this.price % 1000 !== 0) {
      this.toast.warning('Giá gốc phải > 0 và chia hết cho 1.000đ.');
      return;
    }
    if (this.salePrice !== null && (this.salePrice < 0 || this.salePrice > this.price || this.salePrice % 1000 !== 0)) {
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
    if (this.imageUrl.trim()) fd.append('imageUrl', this.imageUrl.trim());
    if (this.selectedFile) fd.append('image', this.selectedFile);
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
