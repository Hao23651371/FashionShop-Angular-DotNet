import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import { Component, OnInit, PLATFORM_ID, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { resolveColorHex } from '../../core/utils/color-swatch.util';
import { AdminService } from './admin.service';

@Component({
  selector: 'app-admin-statistics',
  standalone: true,
  imports: [FormsModule, DecimalPipe, RouterLink],
  templateUrl: './admin-statistics.component.html',
  styleUrl: './admin-statistics.component.css',
})
export class AdminStatisticsComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly auth = inject(AuthService);
  readonly ranges = ['Hôm nay', '7 ngày', 'Tháng này', '30 ngày', 'Quý này', 'Tùy chọn'];
  active = 3;
  search = '';
  readonly period = signal<any>(null);
  peak = 1;

  startDate = '';
  endDate = '';

  readonly loading = signal(true);
  readonly exporting = signal(false);
  readonly data = signal<any>(null);

  ngOnInit(): void {
    this.range(3);
  }

  colorHex(name: string, hex?: string | null): string {
    return resolveColorHex(name, hex);
  }

  barHeightPercent(revenue: number): number {
    if (!revenue || this.peak <= 0) return 3;
    return Math.min(78, Math.max(6, Math.round((revenue / this.peak) * 76)));
  }

  results(): any[] {
    const key = this.search.toLowerCase().trim();
    if (!key) return [];
    return (this.data()?.weeklyData || [])
      .flatMap((period: any) => (period.items || []).map((i: any) => ({ ...i, period })))
      .filter((i: any) => `${i.orderCode || ''} ${i.productName || ''}`.toLowerCase().includes(key))
      .slice(0, 8);
  }

  range(i: number): void {
    this.active = i;
    if (i === 5) return;
    const today = new Date();
    const fmt = (v: Date) =>
      new Date(v.getTime() - v.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    this.endDate = fmt(today);
    if (i === 1) today.setDate(today.getDate() - 6);
    if (i === 2) today.setDate(1);
    if (i === 3) today.setDate(today.getDate() - 29);
    if (i === 4) today.setMonth(3 * Math.floor(today.getMonth() / 3), 1);
    this.startDate = fmt(today);
    this.load();
  }

  load(): void {
    if (this.startDate && this.endDate && this.startDate > this.endDate) {
      this.toast.warning('Khoảng ngày không hợp lệ.');
      return;
    }
    this.loading.set(true);
    this.period.set(null);
    this.search = '';
    this.admin.getStatistics(this.startDate || undefined, this.endDate || undefined).subscribe({
      next: (res) => {
        const weekly: any[] = res.weeklyData || [];
        this.peak = Math.max(1, ...weekly.map((b: any) => Number(b.revenue) || 0));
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
    this.exporting.set(true);
    this.admin.exportStatisticsExcel(this.startDate || undefined, this.endDate || undefined).subscribe({
      next: (blob) => {
        this.exporting.set(false);
        if (isPlatformBrowser(this.platformId)) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `Bao-cao-thong-ke_${this.startDate}_${this.endDate}.xlsx`;
          a.click();
          URL.revokeObjectURL(url);
        }
        this.toast.success('Đã tải báo cáo Excel.');
      },
      error: () => {
        this.exporting.set(false);
        this.toast.error('Không thể xuất báo cáo Excel.');
      },
    });
  }
}
