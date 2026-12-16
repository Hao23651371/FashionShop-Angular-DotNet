import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiErrorResponse } from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [FormsModule, DecimalPipe, RouterLink],
  template: `
    <div class="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
      <div>
        <h1 class="h4 fw-bold mb-1">Tổng quan kinh doanh</h1>
        <small class="text-muted">{{ data()?.todayFormatted || 'FashionShop Studio & Atelier' }}</small>
      </div>
      <div class="d-flex gap-2 align-items-center">
        <input type="date" class="form-control form-control-sm" [(ngModel)]="filterDate" (ngModelChange)="load()" />
        <button type="button" class="btn btn-dark btn-sm" (click)="load()">Làm mới</button>
      </div>
    </div>

    @if (loading()) {
      <div class="custom-card p-5 text-center text-muted">
        <div class="spinner-border spinner-border-sm me-2"></div>Đang tải bảng điều khiển...
      </div>
    } @else if (data(); as d) {
      <!-- KPI Row -->
      <div class="row g-3 mb-4">
        <div class="col-md-3">
          <div class="custom-card p-3 h-100">
            <small class="text-muted">Doanh thu tháng {{ d.targetMonth }}/{{ d.targetYear }}</small>
            <div class="h4 fw-bold text-primary my-1">{{ d.totalRevenue | number: '1.0-0' }}đ</div>
            <small class="text-success fw-semibold">{{ d.revenueGrowthRateText }}</small>
          </div>
        </div>
        <div class="col-md-3">
          <div class="custom-card p-3 h-100">
            <small class="text-muted">Đơn thành công</small>
            <div class="h4 fw-bold my-1">{{ d.successfulOrders }}</div>
            <small class="text-muted">Tỷ lệ hoàn tất: {{ d.fulfillmentRate | number: '1.0-1' }}%</small>
          </div>
        </div>
        <div class="col-md-3">
          <div class="custom-card p-3 h-100">
            <small class="text-muted">Doanh thu hôm nay (gồm PENDING)</small>
            <div class="h4 fw-bold text-success my-1">{{ d.todayTotalRevenue | number: '1.0-0' }}đ</div>
            <small class="text-muted">Chờ duyệt: {{ d.todayPendingOrdersCount }} • Đã duyệt: {{ d.todayConfirmedOrdersCount }}</small>
          </div>
        </div>
        <div class="col-md-3">
          <div class="custom-card p-3 h-100">
            <div class="d-flex justify-content-between align-items-center">
              <small class="text-muted">Mục tiêu tháng</small>
              @if (d.canEditActiveTarget) {
                <button type="button" class="btn btn-link btn-sm p-0 text-decoration-none" (click)="targetModalOpen.set(true)">Sửa</button>
              }
            </div>
            <div class="h5 fw-bold my-1">{{ d.monthlyTarget | number: '1.0-0' }}đ</div>
            <div class="progress" style="height: 6px">
              <div class="progress-bar bg-primary" [style.width.%]="d.targetAchievedPercentClamped"></div>
            </div>
            <small class="text-muted">{{ d.targetAchievedPercent | number: '1.0-1' }}% mục tiêu</small>
          </div>
        </div>
      </div>

      <!-- Charts -->
      <div class="row g-4 mb-4">
        <div class="col-lg-8">
          <div class="custom-card p-4 h-100">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h2 class="h6 fw-bold mb-0">Biểu đồ doanh thu 12 tháng ({{ d.selectedYear }})</h2>
              <small class="text-muted">{{ d.peakMonthNote }}</small>
            </div>
            <div #annualChartEl style="min-height: 280px"></div>
          </div>
        </div>
        <div class="col-lg-4">
          <div class="custom-card p-4 h-100">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h2 class="h6 fw-bold mb-0">Đơn chờ duyệt ({{ d.pendingOrders?.length ?? 0 }})</h2>
              @if ((d.pendingOrders?.length ?? 0) > 0) {
                <button type="button" class="btn btn-success btn-sm" (click)="confirmAll()">Duyệt tất cả</button>
              }
            </div>

            @if ((d.pendingOrders?.length ?? 0) === 0) {
              <div class="text-center text-muted small py-5">Không có đơn chờ duyệt.</div>
            } @else {
              <div class="d-flex flex-column gap-2" style="max-height: 290px; overflow-y: auto">
                @for (po of d.pendingOrders; track po.id) {
                  <div class="border rounded-3 p-2 small d-flex justify-content-between align-items-center gap-2">
                    <div class="min-w-0">
                      <a [routerLink]="['/admin/orders', po.id]" class="fw-bold font-monospace text-dark text-decoration-none">
                        {{ po.orderCode }}
                      </a>
                      <div class="text-truncate text-muted">{{ po.recipientName }} • {{ po.totalAmount | number: '1.0-0' }}đ</div>
                    </div>
                    <div class="btn-group btn-group-sm flex-shrink-0">
                      <button type="button" class="btn btn-outline-success" title="Duyệt" (click)="quickConfirm(po.id)">
                        <i class="bi bi-check-lg"></i>
                      </button>
                      <button type="button" class="btn btn-outline-danger" title="Hủy" (click)="quickCancel(po.id)">
                        <i class="bi bi-x-lg"></i>
                      </button>
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        </div>
      </div>

      <!-- Top 5 Products -->
      <div class="custom-card p-4">
        <h2 class="h6 fw-bold mb-3">Top 5 sản phẩm bán chạy trong tháng</h2>
        <div class="table-responsive">
          <table class="table table-sm align-middle small mb-0">
            <thead class="table-light">
              <tr>
                <th>#</th>
                <th>Sản phẩm</th>
                <th>Danh mục</th>
                <th class="text-center">Đã bán</th>
                <th class="text-end">Doanh thu</th>
                <th class="text-end">Tỷ trọng</th>
              </tr>
            </thead>
            <tbody>
              @for (tp of d.topProducts || []; track tp.rank) {
                <tr>
                  <td class="fw-bold">{{ tp.rank }}</td>
                  <td class="fw-semibold">{{ tp.productName }}</td>
                  <td>{{ tp.categoryName }}</td>
                  <td class="text-center">{{ tp.soldQuantity }}</td>
                  <td class="text-end fw-semibold">{{ tp.revenue | number: '1.0-0' }}đ</td>
                  <td class="text-end">{{ tp.sharePercent | number: '1.0-1' }}%</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    }

    <!-- Target Modal -->
    @if (targetModalOpen()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content border-0 shadow-lg rounded-4">
            <div class="modal-header border-0 pb-0">
              <h5 class="modal-title fw-bold">Cập nhật mục tiêu doanh số tháng</h5>
              <button type="button" class="btn-close" (click)="targetModalOpen.set(false)"></button>
            </div>
            <form (ngSubmit)="saveTarget()">
              <div class="modal-body small">
                <div class="mb-3">
                  <label class="form-label fw-semibold">Chỉ tiêu doanh thu (VNĐ)</label>
                  <input type="number" name="monthlyTarget" class="form-control" min="0" [(ngModel)]="targetForm.monthlyTarget" required />
                </div>
                <div>
                  <label class="form-label fw-semibold">Ghi chú nổi bật</label>
                  <input type="text" name="highlightNote" class="form-control" [(ngModel)]="targetForm.highlightNote" />
                </div>
              </div>
              <div class="modal-footer border-0 pt-0">
                <button type="button" class="btn btn-outline-secondary btn-sm" (click)="targetModalOpen.set(false)">Hủy</button>
                <button type="submit" class="btn btn-dark btn-sm">Lưu mục tiêu</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    }
  `,
})
export class AdminDashboardComponent implements OnInit, OnDestroy {
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);

  @ViewChild('annualChartEl') annualChartEl?: ElementRef<HTMLDivElement>;
  private chartInstance: { destroy(): void } | null = null;

  filterDate = '';
  readonly loading = signal(true);
  readonly data = signal<any>(null);
  readonly targetModalOpen = signal(false);
  targetForm = { monthlyTarget: 0, highlightNote: '' };

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.admin.getDashboard({ date: this.filterDate || undefined }).subscribe({
      next: (res) => {
        this.data.set(res);
        this.targetForm = {
          monthlyTarget: res.monthlyTarget ?? 0,
          highlightNote: res.peakMonthNote ?? '',
        };
        this.loading.set(false);
        setTimeout(() => void this.renderChart(res), 0);
      },
      error: () => {
        this.loading.set(false);
        this.toast.error('Không thể tải dữ liệu Dashboard.');
      },
    });
  }

  private async renderChart(d: any): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || !this.annualChartEl?.nativeElement) return;
    this.chartInstance?.destroy();
    const ApexCharts = (await import('apexcharts')).default;
    const chart = new ApexCharts(this.annualChartEl.nativeElement, {
      chart: { type: 'bar', height: 280, toolbar: { show: false } },
      series: [{ name: 'Doanh thu (VNĐ)', data: d.chartRevenues || [] }],
      xaxis: { categories: d.chartLabels || [] },
      colors: ['#5c56f6'],
      plotOptions: { bar: { borderRadius: 6, columnWidth: '50%' } },
      dataLabels: { enabled: false },
    });
    await chart.render();
    this.chartInstance = chart;
  }

  saveTarget(): void {
    const d = this.data();
    this.admin
      .updateDashboardTarget({
        monthlyTarget: this.targetForm.monthlyTarget,
        highlightNote: this.targetForm.highlightNote,
        targetMonth: d?.targetMonth,
        targetYear: d?.targetYear,
      })
      .subscribe({
        next: () => {
          this.targetModalOpen.set(false);
          this.toast.success('Đã cập nhật mục tiêu tháng.');
          this.load();
        },
        error: (err: HttpErrorResponse) => this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể lưu mục tiêu.'),
      });
  }

  quickConfirm(id: number): void {
    this.admin.quickConfirmOrder(id).subscribe({
      next: (res) => {
        this.toast.success(res.message || 'Đã xác nhận đơn.');
        this.load();
      },
      error: () => this.toast.error('Không thể xác nhận đơn.'),
    });
  }

  confirmAll(): void {
    this.admin.quickConfirmAllOrders().subscribe({
      next: (res) => {
        this.toast.success(res.message || `Đã xác nhận ${res.count} đơn chờ.`);
        this.load();
      },
      error: () => this.toast.error('Không thể duyệt hàng loạt.'),
    });
  }

  quickCancel(id: number): void {
    this.admin.quickCancelOrder(id).subscribe({
      next: (res) => {
        this.toast.warning(res.message || 'Đã hủy đơn.');
        this.load();
      },
      error: () => this.toast.error('Không thể hủy đơn.'),
    });
  }

  ngOnDestroy(): void {
    this.chartInstance?.destroy();
  }
}
