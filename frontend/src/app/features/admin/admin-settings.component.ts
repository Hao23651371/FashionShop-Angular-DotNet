import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ApiErrorResponse } from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-settings',
  standalone: true,
  template: `
    <div class="dashboard-page">
      <div class="dashboard-topbar">
        <div class="dashboard-breadcrumb">HỆ THỐNG &gt; <span>TRỢ GIÚP &amp; THIẾT LẬP</span></div>
        <h1 class="dashboard-title">Trợ giúp &amp; Thiết lập hệ thống</h1>
        <p class="dashboard-subtitle">
          Đồng bộ chỉ mục tìm kiếm ngữ nghĩa pgvector AI và tra cứu thông số vận hành hệ thống.
        </p>
      </div>

      <div class="row g-4">
        <div class="col-lg-6">
          <div class="atelier-card">
            <div class="d-flex align-items-center gap-2 mb-3 pb-2 border-bottom">
              <div class="kpi-icon-badge kpi-icon-purple"><i class="bi bi-cpu-fill"></i></div>
              <div>
                <h2 class="h6 fw-bold mb-0">
                  Đồng bộ chỉ mục Vector AI (pgvector + Ollama bge-m3)
                </h2>
                <small class="text-muted">Phục vụ tìm kiếm ngữ nghĩa cho Chatbot Stylist</small>
              </div>
            </div>
            <p class="small text-muted mb-3">
              Tạo lại vector embedding (1024 chiều) cho toàn bộ sản phẩm đang kinh doanh. Hãy chạy
              lại sau khi thêm mới nhiều sản phẩm, đổi danh mục hoặc nạp dữ liệu mẫu.
            </p>
            <button
              type="button"
              class="btn-export-purple"
              [disabled]="rebuilding()"
              (click)="rebuild()"
            >
              @if (rebuilding()) {
                <span class="spinner-border spinner-border-sm"></span>
                <span>Đang đồng bộ vector...</span>
              } @else {
                <i class="bi bi-arrow-repeat"></i>
                <span>Rebuild Vector Embeddings</span>
              }
            </button>
            @if (resultMsg()) {
              <div class="alert alert-info small py-2 mt-3 mb-0">{{ resultMsg() }}</div>
            }
          </div>
        </div>

        <div class="col-lg-6">
          <div class="atelier-card">
            <div class="d-flex align-items-center gap-2 mb-3 pb-2 border-bottom">
              <div class="kpi-icon-badge kpi-icon-cyan"><i class="bi bi-info-circle-fill"></i></div>
              <div>
                <h2 class="h6 fw-bold mb-0">Thông tin kiến trúc &amp; Tích hợp</h2>
                <small class="text-muted">Cấu hình chuẩn FashionShop Angular + .NET 10</small>
              </div>
            </div>
            <ul class="small text-muted mb-0 d-flex flex-column gap-2 ps-3">
              <li>
                Frontend: <strong>Angular 21 + SSR</strong> (<code>http://localhost:4200</code>)
              </li>
              <li>
                Backend:
                <strong>ASP.NET Core 10 Web API + PostgreSQL 17 / pgvector</strong>
                (<code>http://localhost:5000</code>)
              </li>
              <li>
                Xác thực: <strong>JWT Bearer (RAM)</strong> +
                <strong>Refresh Token Cookie HttpOnly</strong> (7 ngày tuyệt đối)
              </li>
              <li>
                Tích hợp tự động hóa: <strong>n8n Daily Report PDF</strong> &amp;
                <strong>MCP Server</strong> (<code>X-Api-Key</code>)
              </li>
            </ul>
          </div>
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
        this.toast.error(
          (err.error as ApiErrorResponse)?.message || 'Ollama không sẵn sàng hoặc lỗi đồng bộ.',
        );
      },
    });
  }
}
