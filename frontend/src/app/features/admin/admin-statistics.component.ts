import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToastService } from '../../core/services/toast.service';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-statistics',
  standalone: true,
  imports: [FormsModule, DecimalPipe],
  template: `
    <div class="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
      <div>
        <h1 class="h4 fw-bold mb-1">Thống kê doanh thu &amp; Phân tích</h1>
        <small class="text-muted">{{ data()?.dateRangeLabel || 'So sánh hiệu suất theo khoảng ngày' }}</small>
      </div>
      <div class="d-flex gap-2 align-items-center flex-wrap">
        <input type="date" class="form-control form-control-sm" style="width: auto" [(ngModel)]="startDate" />
        <input type="date" class="form-control form-control-sm" style="width: auto" [(ngModel)]="endDate" />
        <button type="button" class="btn btn-dark btn-sm" (click)="load()">Xem báo cáo</button>
        <button type="button" class="btn btn-outline-success btn-sm" (click)="exportExcel()">
          <i class="bi bi-file-earmark-excel me-1"></i>Xuất Excel
        </button>
      </div>
    </div>

    @if (loading()) {
      <div class="custom-card p-5 text-center text-muted">Đang tổng hợp thống kê...</div>
    } @else if (data(); as s) {
      <div class="row g-3 mb-4">
        <div class="col-6 col-md-3">
          <div class="custom-card p-3">
            <small class="text-muted">Doanh thu thuần</small>
            <div class="h5 fw-bold text-primary my-1">{{ s.revenueKpi?.value | number: '1.0-0' }}đ</div>
            <small class="text-muted">Tăng trưởng: {{ s.revenueKpi?.growthRate | number: '1.0-1' }}%</small>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="custom-card p-3">
            <small class="text-muted">Số đơn hợp lệ</small>
            <div class="h5 fw-bold my-1">{{ s.ordersKpi?.value }}</div>
            <small class="text-muted">Tăng trưởng: {{ s.ordersKpi?.growthRate | number: '1.0-1' }}%</small>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="custom-card p-3">
            <small class="text-muted">Giá trị đơn TB (AOV)</small>
            <div class="h5 fw-bold my-1">{{ s.aovKpi?.value | number: '1.0-0' }}đ</div>
            <small class="text-muted">{{ s.itemsPerOrder | number: '1.0-1' }} SP / đơn</small>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="custom-card p-3">
            <small class="text-muted">Tổng giảm giá</small>
            <div class="h5 fw-bold text-danger my-1">{{ s.discountAmount | number: '1.0-0' }}đ</div>
            <small class="text-muted">{{ s.discountRate | number: '1.0-1' }}% trên doanh thu gộp</small>
          </div>
        </div>
      </div>

      <div class="row g-4 mb-4">
        <div class="col-lg-6">
          <div class="custom-card p-4 h-100">
            <h2 class="h6 fw-bold mb-3">Kênh thanh toán</h2>
            @for (ch of s.channelRevenues || []; track ch.channelName) {
              <div class="d-flex justify-content-between align-items-center small py-2 border-bottom">
                <div>
                  <strong>{{ ch.channelName }}</strong>
                  <div class="text-muted">{{ ch.totalOrders }} đơn ({{ ch.completedOrders }} hoàn thành, {{ ch.cancelledOrders }} hủy)</div>
                </div>
                <div class="text-end">
                  <div class="fw-bold">{{ ch.revenue | number: '1.0-0' }}đ</div>
                  <small class="text-muted">{{ ch.share | number: '1.0-1' }}%</small>
                </div>
              </div>
            }
          </div>
        </div>

        <div class="col-lg-6">
          <div class="custom-card p-4 h-100">
            <h2 class="h6 fw-bold mb-3">Cảnh báo tồn kho khẩn cấp (≤ 5)</h2>
            <div class="small text-muted mb-2">
              Hết hàng: <strong class="text-danger">{{ s.totalOutOfStockCount }}</strong> •
              Sắp hết (1–5): <strong class="text-warning">{{ s.totalLowStockCount }}</strong>
            </div>
            @for (item of s.urgentLowStockItems || []; track item.productId) {
              <div class="d-flex justify-content-between align-items-center small py-2 border-bottom">
                <div>
                  <div class="fw-semibold">{{ item.productName }}</div>
                  <small class="text-muted">{{ item.categoryName }} • {{ item.recommendation }}</small>
                </div>
                <span class="badge bg-danger-subtle text-danger">Còn {{ item.currentStock }}</span>
              </div>
            }
          </div>
        </div>
      </div>

      <div class="custom-card p-4">
        <h2 class="h6 fw-bold mb-3">Top 5 sản phẩm doanh thu cao nhất</h2>
        <div class="table-responsive">
          <table class="table table-sm align-middle small mb-0">
            <thead class="table-light">
              <tr>
                <th>#</th>
                <th>Sản phẩm</th>
                <th class="text-center">SL bán</th>
                <th class="text-end">Doanh thu</th>
                <th class="text-center">Tồn kho</th>
                <th>Đề xuất</th>
              </tr>
            </thead>
            <tbody>
              @for (p of s.topProducts || []; track p.rank) {
                <tr>
                  <td class="fw-bold">{{ p.rank }}</td>
                  <td class="fw-semibold">{{ p.productName }}</td>
                  <td class="text-center">{{ p.soldQuantity }}</td>
                  <td class="text-end fw-semibold">{{ p.revenue | number: '1.0-0' }}đ</td>
                  <td class="text-center">{{ p.currentStock }}</td>
                  <td class="text-muted">{{ p.recommendation }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    }
  `,
})
export class AdminStatisticsComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);

  startDate = '';
  endDate = '';
  readonly loading = signal(true);
  readonly data = signal<any>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.admin.getStatistics(this.startDate || undefined, this.endDate || undefined).subscribe({
      next: (res) => {
        this.data.set(res);
        this.startDate = res.startDate || this.startDate;
        this.endDate = res.endDate || this.endDate;
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.toast.error('Không thể tải báo cáo thống kê.');
      },
    });
  }

  exportExcel(): void {
    this.admin.exportStatisticsExcel(this.startDate || undefined, this.endDate || undefined).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Bao-cao-thong-ke_${this.startDate}_${this.endDate}.xlsx`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.toast.error('Không thể xuất báo cáo Excel.'),
    });
  }
}
