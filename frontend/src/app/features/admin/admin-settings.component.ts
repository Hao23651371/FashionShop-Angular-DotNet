import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ApiErrorResponse } from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-settings',
  standalone: true,
  template: `
    <div class="mb-4">
      <h1 class="h4 fw-bold mb-1">Trợ giúp &amp; Thiết lập hệ thống</h1>
      <small class="text-muted">Đồng bộ chỉ mục tìm kiếm ngữ nghĩa pgvector và hướng dẫn vận hành</small>
    </div>

    <div class="row g-4">
      <div class="col-lg-6">
        <div class="custom-card p-4">
          <h2 class="h6 fw-bold mb-2">Đồng bộ chỉ mục Vector AI (pgvector + Ollama bge-m3)</h2>
          <p class="small text-muted mb-3">
            Tạo lại vector embedding (1024 chiều) cho toàn bộ sản phẩm đang hoạt động. Dùng khi thay đổi danh mục hoặc nạp dữ liệu mới.
          </p>
          <button type="button" class="btn btn-dark btn-sm" [disabled]="rebuilding()" (click)="rebuild()">
            @if (rebuilding()) {
              <span class="spinner-border spinner-border-sm me-2"></span>Đang đồng bộ vector...
            } @else {
              <i class="bi bi-arrow-repeat me-1"></i>Rebuild Vector Embeddings
            }
          </button>
          @if (resultMsg()) {
            <div class="alert alert-info small py-2 mt-3 mb-0">{{ resultMsg() }}</div>
          }
        </div>
      </div>

      <div class="col-lg-6">
        <div class="custom-card p-4">
          <h2 class="h6 fw-bold mb-2">Thông tin kiến trúc &amp; Tích hợp</h2>
          <ul class="small text-muted mb-0">
            <li>Frontend: Angular 21 + SSR (<code>http://localhost:4200</code>)</li>
            <li>Backend: ASP.NET Core 10 Web API + PostgreSQL 17/pgvector (<code>http://localhost:5000</code>)</li>
            <li>Xác thực: JWT Bearer (RAM) + Refresh Token Cookie HttpOnly (7 ngày tuyệt đối)</li>
            <li>Tích hợp: n8n Daily Report PDF &amp; MCP Server (<code>X-Api-Key</code>)</li>
          </ul>
        </div>
      </div>
    </div>
  `,
})
export class AdminSettingsComponent {
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);

  readonly rebuilding = signal(false);
  readonly resultMsg = signal<string | null>(null);

  rebuild(): void {
    this.rebuilding.set(true);
    this.resultMsg.set(null);
    this.admin.rebuildEmbeddings().subscribe({
      next: (res) => {
        this.rebuilding.set(false);
        this.resultMsg.set(res.message || `Đã lập chỉ mục ${res.indexedCount} sản phẩm.`);
        this.toast.success('Đồng bộ vector hoàn tất.');
      },
      error: (err: HttpErrorResponse) => {
        this.rebuilding.set(false);
        this.toast.error((err.error as ApiErrorResponse)?.message || 'Ollama không sẵn sàng hoặc lỗi đồng bộ.');
      },
    });
  }
}
