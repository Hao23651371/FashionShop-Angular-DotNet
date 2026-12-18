import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiErrorResponse } from '../../core/models/api.models';
import { ToastService } from '../../core/services/toast.service';
import { AdminService } from './admin.service';

type ChartGrain = 'today' | 'week' | 'month';
type PipelineGrain = 'today' | 'week' | 'month' | 'year' | 'all';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [FormsModule, DecimalPipe, RouterLink],
  template: `
    <div class="dashboard-page">
      <!-- 1. HEADER & ACTION TOOLBAR -->
      <div
        class="dashboard-topbar d-flex flex-column flex-xl-row justify-content-between align-items-xl-center gap-3"
      >
        <div>
          <div class="dashboard-breadcrumb">TỔNG QUAN &gt; <span>TỔNG QUAN KINH DOANH</span></div>
          <h1 class="dashboard-title">Tổng quan kinh doanh</h1>
          <p class="dashboard-subtitle">
            Chào mừng quay trở lại, đây là hiệu suất bán hàng của Atelier Fashion hôm nay.
          </p>
        </div>

        <div class="d-flex align-items-center gap-2 flex-wrap">
          <button type="button" class="dashboard-action-pill" (click)="dateModalOpen.set(true)">
            <i class="bi bi-calendar3 text-secondary"></i>
            <span>
              Tháng {{ data()?.targetMonth ?? currentMonth }}/{{
                data()?.targetYear ?? currentYear
              }}
              @if (data()?.currentFilterDate) {
                ({{ data()?.currentFilterDate }})
              }
            </span>
            <i class="bi bi-chevron-down ms-1 text-muted" style="font-size: 0.7rem"></i>
          </button>

          <button
            type="button"
            class="dashboard-action-pill"
            title="Chỉnh sửa mục tiêu doanh thu lưu trên database"
            (click)="openTargetModal()"
          >
            <i class="bi bi-sliders2 text-primary"></i>
            <span>Cấu hình mục tiêu</span>
          </button>

          <button
            type="button"
            class="btn-export-purple"
            [disabled]="exporting()"
            (click)="exportReport()"
            title="Xuất toàn bộ báo cáo doanh thu ra Excel"
          >
            <i class="bi bi-file-earmark-arrow-down-fill"></i>
            <span>
              @if (exporting()) {
                Đang xuất...
              } @else {
                Xuất báo cáo
              }
            </span>
          </button>
        </div>
      </div>

      @if (loading()) {
        <div class="atelier-card text-center py-5 text-muted">
          <div class="spinner-border spinner-border-sm me-2"></div>
          Đang tải dữ liệu tổng quan kinh doanh...
        </div>
      } @else if (data(); as d) {
        <!-- 2. TWO-COLUMN MAIN GRID (Left: KPI + Chart/Dispatcher, Right: Top 5 Products) -->
        <div class="row g-3">
          <!-- LEFT COLUMN (8 cols) -->
          <div class="col-12 col-xl-8 d-flex flex-column gap-3">
            <!-- 2 KPI CARDS -->
            <div class="row g-3">
              <!-- KPI 1: TỔNG DOANH THU -->
              <div class="col-12 col-md-6">
                <div class="atelier-card">
                  <div class="kpi-header">
                    <span class="kpi-label">Tổng doanh thu</span>
                    <div class="kpi-icon-badge kpi-icon-purple">
                      <i class="bi bi-wallet2"></i>
                    </div>
                  </div>

                  <div class="kpi-value">
                    <span>{{ d.totalRevenue ?? 0 | number: '1.0-0' }}</span>
                    <span class="kpi-value-unit">đ</span>
                  </div>

                  <div class="d-flex align-items-center">
                    <span
                      class="kpi-trend-badge"
                      [class.trend-up]="(d.revenueGrowthRate ?? 0) >= 0"
                      [class.trend-down]="(d.revenueGrowthRate ?? 0) < 0"
                    >
                      <i
                        class="bi"
                        [class.bi-arrow-up-right]="(d.revenueGrowthRate ?? 0) >= 0"
                        [class.bi-arrow-down-right]="(d.revenueGrowthRate ?? 0) < 0"
                      ></i>
                      <span>{{ d.revenueGrowthRateText || '0%' }}</span>
                    </span>
                    <span class="trend-subtext">so với tháng trước</span>
                  </div>

                  <div class="target-progress-box">
                    <div class="target-labels">
                      <span class="target-label-text">Mục tiêu tháng {{ d.targetMonth }}:</span>
                      @if (d.hasMonthlyTarget) {
                        <span class="target-achieved-text">
                          {{ d.targetAchievedPercent ?? 0 | number: '1.1-1' }}% đạt được ({{
                            d.monthlyTarget ?? 0 | number: '1.0-0'
                          }}
                          đ)
                        </span>
                      } @else {
                        <span class="target-achieved-text text-muted fst-italic"
                          >Chưa đặt mục tiêu</span
                        >
                      }
                    </div>
                    <div class="progress-bar-atelier">
                      <div
                        class="progress-fill-purple"
                        [style.width.%]="d.targetAchievedPercentClamped ?? 0"
                      ></div>
                    </div>
                  </div>
                </div>
              </div>

              <!-- KPI 2: ĐƠN HÀNG THÀNH CÔNG -->
              <div class="col-12 col-md-6">
                <div class="atelier-card">
                  <div class="kpi-header">
                    <span class="kpi-label">Đơn hàng thành công</span>
                    <div class="kpi-icon-badge kpi-icon-cyan">
                      <i class="bi bi-bag-check-fill"></i>
                    </div>
                  </div>

                  <div class="kpi-value">
                    <span>{{ d.successfulOrders ?? 0 | number: '1.0-0' }}</span>
                    <span class="kpi-value-unit" style="font-size: 1.1rem; font-weight: 600"
                      >đơn</span
                    >
                  </div>

                  <div class="d-flex align-items-center">
                    <span
                      class="kpi-trend-badge"
                      [class.trend-up]="(d.ordersGrowthRate ?? 0) >= 0"
                      [class.trend-down]="(d.ordersGrowthRate ?? 0) < 0"
                    >
                      <i
                        class="bi"
                        [class.bi-arrow-up-right]="(d.ordersGrowthRate ?? 0) >= 0"
                        [class.bi-arrow-down-right]="(d.ordersGrowthRate ?? 0) < 0"
                      ></i>
                      <span>{{ d.ordersGrowthRateText || '0%' }}</span>
                    </span>
                    <span class="trend-subtext">so với cùng kỳ</span>
                  </div>

                  <div class="kpi-footer-row">
                    <span class="text-muted fw-semibold">Tỷ lệ hoàn thành đơn:</span>
                    <span class="fw-bold text-dark"
                      >{{ d.fulfillmentRate ?? 0 | number: '1.1-1' }}% giao dịch</span
                    >
                  </div>
                </div>
              </div>
            </div>

            <!-- INTERACTIVE CHART + TODAY ORDERS DISPATCHER -->
            <div class="atelier-card">
              <div class="chart-controls-row">
                <div>
                  <div class="d-flex align-items-center gap-2 mb-1">
                    <h5 class="fw-bold text-dark mb-0" style="font-size: 1.05rem">
                      @if (chartGrain() === 'today') {
                        Biểu đồ Đơn hàng phát sinh trong ngày
                      } @else if (chartGrain() === 'week') {
                        Biểu đồ Doanh thu &amp; Đơn hàng 7 ngày qua
                      } @else {
                        Biểu đồ Doanh thu 12 tháng ({{ d.selectedYear }})
                      }
                    </h5>
                    @if (chartGrain() === 'today') {
                      <span
                        class="badge bg-danger-subtle text-danger border border-danger-subtle rounded-pill px-2 py-0"
                        style="font-size: 0.7rem"
                      >
                        <i class="bi bi-record-fill text-danger me-1 blink-animation"></i>Live 24h
                      </span>
                    }
                  </div>
                  <p class="text-muted small mb-0">
                    @if (chartGrain() === 'today') {
                      Theo dõi đơn đặt theo 24 khung giờ • Nhấp mốc giờ trên biểu đồ để lọc nhanh
                      danh sách bên dưới
                    } @else if (chartGrain() === 'week') {
                      Tổng hợp biến động doanh thu và số lượng đơn hàng trong 7 ngày gần nhất
                    } @else {
                      {{
                        d.peakMonthNote ||
                          'Theo dõi xu hướng doanh thu theo từng tháng trong năm tài chính'
                      }}
                    }
                  </p>
                </div>

                <div class="grain-toggle-group">
                  <button
                    type="button"
                    class="grain-btn"
                    [class.active]="chartGrain() === 'today'"
                    (click)="switchChartGrain('today')"
                  >
                    <i class="bi bi-clock-history me-1"></i>Hôm nay (24h)
                  </button>
                  <button
                    type="button"
                    class="grain-btn"
                    [class.active]="chartGrain() === 'week'"
                    (click)="switchChartGrain('week')"
                  >
                    <i class="bi bi-calendar-week me-1"></i>7 ngày qua
                  </button>
                  <button
                    type="button"
                    class="grain-btn"
                    [class.active]="chartGrain() === 'month'"
                    (click)="switchChartGrain('month')"
                  >
                    <i class="bi bi-calendar3 me-1"></i>12 tháng
                  </button>
                </div>
              </div>

              <div class="chart-legend-wrap flex-wrap">
                @if (chartGrain() === 'today') {
                  <span><i class="legend-dot" style="background: #4f46e5"></i> Đơn phát sinh</span>
                  <span
                    ><i class="legend-dot" style="background: #10b981"></i> Đã xử lý / Xác
                    nhận</span
                  >
                  <span><i class="legend-dot" style="background: #f59e0b"></i> Chờ duyệt</span>
                } @else {
                  <span
                    ><i class="legend-dot" style="background: #4f46e5"></i> Doanh thu (VNĐ)</span
                  >
                  <span><i class="legend-dot" style="background: #06b6d4"></i> Số đơn hàng</span>
                }

                <span class="badge bg-light text-dark border ms-auto py-1 px-2">
                  <i class="bi bi-bag-check text-primary me-1"></i>Hôm nay:
                  <strong class="text-primary">{{ d.todayPipeline?.totalOrders ?? 0 }}</strong> đơn
                </span>
                <span
                  class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle py-1 px-2"
                >
                  <i class="bi bi-hourglass-split me-1"></i>Cần duyệt:
                  <strong>{{ d.todayPendingOrdersCount ?? 0 }}</strong>
                </span>
              </div>

              <div #dashboardChartEl style="min-height: 245px"></div>

              <!-- TODAY ORDERS QUICK DISPATCHER -->
              <div class="today-dispatcher-box mt-3 pt-3 border-top">
                <div
                  class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2 mb-2"
                >
                  <div class="d-flex align-items-center gap-2 flex-wrap">
                    <h6
                      class="fw-bold text-dark mb-0 d-flex align-items-center gap-1"
                      style="font-size: 0.95rem"
                    >
                      <i class="bi bi-lightning-charge-fill text-warning"></i>
                      <span>Điều phối &amp; Xử lý nhanh đơn hàng trong ngày</span>
                    </h6>
                    @if (selectedHour() !== null) {
                      <span
                        class="badge bg-primary text-white d-inline-flex align-items-center gap-1 py-1 px-2 rounded-pill"
                      >
                        <i class="bi bi-funnel-fill"></i> Khung giờ: {{ selectedHour() }}:00
                        <button
                          type="button"
                          class="btn-close btn-close-white ms-1"
                          style="width: 0.45rem; height: 0.45rem"
                          aria-label="Xóa lọc giờ"
                          (click)="selectedHour.set(null)"
                        ></button>
                      </span>
                    }
                  </div>

                  <div class="d-flex align-items-center gap-2 flex-wrap">
                    <div class="btn-group btn-group-sm" role="group">
                      <button
                        type="button"
                        class="btn btn-outline-secondary"
                        [class.active]="todayStatusFilter() === 'ALL'"
                        (click)="todayStatusFilter.set('ALL')"
                      >
                        Tất cả ({{ (d.todayOrders || []).length }})
                      </button>
                      <button
                        type="button"
                        class="btn btn-outline-warning"
                        [class.active]="todayStatusFilter() === 'PENDING'"
                        (click)="todayStatusFilter.set('PENDING')"
                      >
                        Cần duyệt ({{ d.todayPendingOrdersCount ?? 0 }})
                      </button>
                      <button
                        type="button"
                        class="btn btn-outline-success"
                        [class.active]="todayStatusFilter() === 'CONFIRMED'"
                        (click)="todayStatusFilter.set('CONFIRMED')"
                      >
                        Đã xử lý ({{ d.todayConfirmedOrdersCount ?? 0 }})
                      </button>
                    </div>

                    <button
                      type="button"
                      class="btn btn-sm btn-success fw-semibold px-2 py-1"
                      [disabled]="confirmableCount() === 0"
                      (click)="confirmAll()"
                    >
                      <i class="bi bi-check2-all me-1"></i> Duyệt tất cả đơn đủ điều kiện ({{ confirmableCount() }})
                    </button>
                  </div>
                </div>

                <div
                  class="today-orders-table-wrapper rounded-3 border"
                  style="max-height: 270px; overflow-y: auto"
                >
                  <table class="table table-hover align-middle mb-0" style="font-size: 0.82rem">
                    <thead class="table-light sticky-top" style="z-index: 1">
                      <tr>
                        <th style="width: 65px">Giờ</th>
                        <th>Mã đơn</th>
                        <th>Khách hàng</th>
                        <th>Tổng tiền</th>
                        <th>Thanh toán</th>
                        <th>Trạng thái</th>
                        <th class="text-end" style="min-width: 110px">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (ord of filteredTodayOrders(); track ord.id) {
                        <tr class="today-order-row">
                          <td class="fw-bold text-secondary font-monospace">
                            {{ ord.timeFormatted || '--:--' }}
                          </td>
                          <td>
                            <a
                              [routerLink]="['/admin/orders', ord.id]"
                              class="fw-bold font-monospace text-primary text-decoration-none"
                            >
                              #{{ ord.orderCode }}
                            </a>
                          </td>
                          <td>
                            <div
                              class="fw-semibold text-dark text-truncate"
                              style="max-width: 140px"
                            >
                              {{ ord.recipientName }}
                            </div>
                            <small class="text-muted font-monospace">{{ ord.phone }}</small>
                          </td>
                          <td>
                            <strong class="text-dark"
                              >{{ ord.totalAmount | number: '1.0-0' }} đ</strong
                            >
                          </td>
                          <td>
                            <span class="badge bg-light text-dark border">{{
                              ord.paymentMethod
                            }}</span>
                          </td>
                          <td>
                            <span
                              class="badge rounded-pill"
                              [class]="ord.statusBadgeClass || 'bg-secondary'"
                            >
                              {{ ord.statusNameVi || ord.status }}
                            </span>
                          </td>
                          <td class="text-end">
                            <div class="d-flex justify-content-end gap-1">
                              @if (ord.canConfirm) {
                                <button
                                  type="button"
                                  class="btn btn-sm btn-success rounded-pill px-2 py-0 fw-semibold"
                                  (click)="quickConfirm(ord.id)"
                                >
                                  <i class="bi bi-check-lg"></i> Duyệt
                                </button>
                              } @else if (ord.status === 'PENDING') {
                                <span class="small text-muted">Chờ thanh toán ví</span>
                              }
                              <a
                                [routerLink]="['/admin/orders', ord.id]"
                                class="btn btn-sm btn-light border rounded-pill px-2 py-0 fw-semibold text-secondary"
                                title="Xem chi tiết"
                              >
                                <i class="bi bi-eye"></i>
                              </a>
                            </div>
                          </td>
                        </tr>
                      } @empty {
                        <tr>
                          <td colspan="7" class="text-center py-4 text-muted">
                            <i class="bi bi-bag-check fs-2 text-secondary d-block mb-1"></i>
                            <span>Không có đơn hàng phù hợp bộ lọc trong ngày hôm nay.</span>
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          <!-- RIGHT COLUMN (4 cols): TOP 5 BEST SELLERS -->
          <div class="col-12 col-xl-4">
            <div class="atelier-card widget-top-sellers">
              <div class="widget-header">
                <div>
                  <div class="widget-title">
                    <i class="bi bi-award-fill text-warning"></i>
                    <span>5 sản phẩm có doanh thu cao nhất</span>
                  </div>
                  <p class="widget-subtitle">
                    Xếp hạng dựa trên lượng tiêu thụ &amp; doanh số thực
                  </p>
                </div>
                <span class="badge-sold-chip">
                  Đã bán {{ d.totalTopProductsSold ?? 0 | number: '1.0-0' }} sp
                </span>
              </div>

              <div class="best-seller-list">
                @for (p of d.topProducts || []; track p.rank) {
                  <div class="best-seller-item">
                    <div class="seller-rank-badge" [class]="'seller-rank-badge rank-' + p.rank">
                      {{ p.rank }}
                    </div>

                    <a
                      [routerLink]="['/admin/products', p.productId, 'edit']"
                      class="seller-thumbnail-wrap"
                    >
                      <img
                        [src]="p.imageUrl || '/images/logo.png'"
                        [alt]="p.productName"
                        class="seller-thumbnail"
                      />
                    </a>

                    <div class="seller-info">
                      <a
                        [routerLink]="['/admin/products', p.productId, 'edit']"
                        class="seller-name"
                      >
                        {{ p.productName }}
                      </a>
                      <div class="seller-meta d-flex align-items-center gap-1">
                        <span>{{ p.sku || p.categoryName }}</span>
                        <a
                          [routerLink]="['/shop', p.productId]"
                          target="_blank"
                          class="text-primary text-decoration-none small ms-1"
                          title="Mở trang sản phẩm"
                        >
                          <i class="bi bi-box-arrow-up-right" style="font-size: 0.7rem"></i>
                        </a>
                      </div>
                      <div class="seller-pricing">
                        <span class="fw-semibold text-secondary"
                          >{{ p.soldQuantity | number: '1.0-0' }} chiếc</span
                        >
                        <span>•</span>
                        <span class="text-muted"
                          >Giá: {{ p.unitPrice ?? 0 | number: '1.0-0' }} đ</span
                        >
                      </div>
                    </div>

                    <div class="seller-stats-col">
                      <div class="seller-revenue">{{ p.revenue | number: '1.0-0' }} đ</div>
                      <div class="seller-share-label">
                        {{ p.sharePercent | number: '1.1-1' }}% tỉ trọng
                      </div>
                      <div class="seller-progress-track">
                        <div
                          class="seller-progress-bar"
                          [class]="'seller-progress-bar bar-rank-' + p.rank"
                          [style.width.%]="p.sharePercent"
                        ></div>
                      </div>
                    </div>
                  </div>
                } @empty {
                  <div class="text-center py-4 text-muted small">
                    Chưa phát sinh dữ liệu bán hàng trong kỳ.
                  </div>
                }
              </div>

              <div class="widget-footer-action">
                <a routerLink="/admin/inventory" class="widget-link-btn">
                  Xem báo cáo danh mục tồn kho chi tiết &rarr;
                </a>
                <button
                  type="button"
                  class="btn-icon-refresh"
                  title="Làm mới số liệu"
                  (click)="load()"
                >
                  <i class="bi bi-arrow-clockwise"></i>
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- 3. ORDER FULFILLMENT PIPELINE BANNER -->
        <div class="atelier-card mt-3">
          <div
            class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2 mb-2"
          >
            <div class="d-flex align-items-center gap-2 flex-wrap">
              <span class="fw-bold text-dark" style="font-size: 0.95rem"
                >Phân bổ trạng thái xử lý đơn hàng:</span
              >
              <span
                class="badge bg-primary-subtle text-primary border border-primary-subtle fw-bold"
              >
                {{ pipelineLabel() }}
              </span>
              <span class="text-muted small">&bull;</span>
              <span class="badge bg-light text-dark border fw-semibold">
                {{ activePipeline().totalOrders ?? 0 }} đơn tổng
              </span>
            </div>

            <div class="d-flex align-items-center gap-2 flex-wrap">
              <div class="grain-toggle-group">
                <button
                  type="button"
                  class="pipeline-grain-btn"
                  [class.active]="pipelineGrain() === 'today'"
                  (click)="pipelineGrain.set('today')"
                >
                  Ngày (Hôm nay)
                </button>
                <button
                  type="button"
                  class="pipeline-grain-btn"
                  [class.active]="pipelineGrain() === 'week'"
                  (click)="pipelineGrain.set('week')"
                >
                  Tuần (7 ngày)
                </button>
                <button
                  type="button"
                  class="pipeline-grain-btn"
                  [class.active]="pipelineGrain() === 'month'"
                  (click)="pipelineGrain.set('month')"
                >
                  Tháng {{ d.targetMonth }}
                </button>
                <button
                  type="button"
                  class="pipeline-grain-btn"
                  [class.active]="pipelineGrain() === 'year'"
                  (click)="pipelineGrain.set('year')"
                >
                  Năm {{ d.selectedYear }}
                </button>
                <button
                  type="button"
                  class="pipeline-grain-btn"
                  [class.active]="pipelineGrain() === 'all'"
                  (click)="pipelineGrain.set('all')"
                >
                  Toàn bộ
                </button>
              </div>

              @if ((d.pendingOrders?.length ?? 0) > 0) {
                <span
                  class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle px-2 py-1"
                >
                  <i class="bi bi-clock-history me-1"></i>Có
                  <strong>{{ d.pendingOrders.length }}</strong> đơn cần duyệt
                </span>
                <button
                  type="button"
                  class="btn btn-sm btn-outline-primary py-0 px-2 fw-semibold"
                  style="font-size: 0.75rem"
                  (click)="pendingModalOpen.set(true)"
                >
                  Xem &amp; duyệt nhanh &rarr;
                </button>
              }
            </div>
          </div>

          <div class="pipeline-bar-wrapper">
            <div
              class="pipeline-segment"
              [style.width.%]="activePipeline().completedPercent ?? 0"
              style="background: #10b981"
              title="Đã hoàn tất"
            ></div>
            <div
              class="pipeline-segment"
              [style.width.%]="activePipeline().processingPercent ?? 0"
              style="background: #4f46e5"
              title="Đang xử lý"
            ></div>
            <div
              class="pipeline-segment"
              [style.width.%]="activePipeline().shippingPercent ?? 0"
              style="background: #06b6d4"
              title="Đang giao"
            ></div>
            <div
              class="pipeline-segment"
              [style.width.%]="activePipeline().cancelledPercent ?? 0"
              style="background: #ef4444"
              title="Hoàn trả/Hủy"
            ></div>
          </div>

          <div class="pipeline-legend-grid">
            <a
              routerLink="/admin/orders"
              [queryParams]="{ status: 'COMPLETED' }"
              class="pipeline-legend-item"
            >
              <i class="legend-dot" style="background: #10b981"></i>
              <span>Đã hoàn tất:</span>
              <strong
                >{{ activePipeline().completedPercent ?? 0 }}% ({{
                  activePipeline().completedCount ?? 0
                }})</strong
              >
            </a>
            <a
              routerLink="/admin/orders"
              [queryParams]="{ status: 'PROCESSING' }"
              class="pipeline-legend-item"
            >
              <i class="legend-dot" style="background: #4f46e5"></i>
              <span>Đang xử lý:</span>
              <strong
                >{{ activePipeline().processingPercent ?? 0 }}% ({{
                  activePipeline().processingCount ?? 0
                }})</strong
              >
            </a>
            <a
              routerLink="/admin/orders"
              [queryParams]="{ status: 'SHIPPING' }"
              class="pipeline-legend-item"
            >
              <i class="legend-dot" style="background: #06b6d4"></i>
              <span>Đang giao:</span>
              <strong
                >{{ activePipeline().shippingPercent ?? 0 }}% ({{
                  activePipeline().shippingCount ?? 0
                }})</strong
              >
            </a>
            <a
              routerLink="/admin/orders"
              [queryParams]="{ status: 'CANCELLED' }"
              class="pipeline-legend-item"
            >
              <i class="legend-dot" style="background: #ef4444"></i>
              <span>Hoàn trả/Hủy:</span>
              <strong
                >{{ activePipeline().cancelledPercent ?? 0 }}% ({{
                  activePipeline().cancelledCount ?? 0
                }})</strong
              >
            </a>
          </div>
        </div>

        <!-- 4. 12-MONTH REVENUE TARGET PROGRESS GRID -->
        @if ((d.monthlyProgressList?.length ?? 0) > 0) {
          <div class="atelier-card mt-3">
            <div
              class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2 mb-3"
            >
              <div class="d-flex align-items-center gap-2">
                <div
                  class="kpi-icon-badge kpi-icon-purple"
                  style="width: 38px; height: 38px; font-size: 1.1rem"
                >
                  <i class="bi bi-calendar-check-fill"></i>
                </div>
                <div>
                  <h5 class="fw-bold text-dark mb-0" style="font-size: 1.05rem">
                    Mục tiêu &amp; Mức độ hoàn thành các tháng
                  </h5>
                  <p class="text-muted small mb-0">
                    Theo dõi doanh thu thực tế so với chỉ tiêu từng tháng trong năm tài chính
                    <strong class="text-primary">{{ d.selectedYear }}</strong>
                  </p>
                </div>
              </div>

              <div class="d-flex align-items-center gap-2 flex-wrap">
                <span class="small text-muted fw-semibold">Năm:</span>
                <select
                  class="form-select form-select-sm rounded-pill fw-semibold border-secondary-subtle"
                  style="width: auto; font-size: 0.8rem"
                  [ngModel]="selectedYear"
                  (ngModelChange)="selectYear($event)"
                >
                  @for (y of d.availableYears || [d.selectedYear]; track y) {
                    <option [ngValue]="y">Năm {{ y }}</option>
                  }
                </select>
                <button
                  type="button"
                  class="btn btn-sm btn-outline-primary rounded-pill px-3 fw-semibold"
                  (click)="openTargetModal()"
                >
                  <i class="bi bi-sliders2 me-1"></i> Cấu hình chỉ tiêu
                </button>
              </div>
            </div>

            <div class="row row-cols-1 row-cols-sm-2 row-cols-lg-3 row-cols-xl-4 g-3">
              @for (m of d.monthlyProgressList; track m.month) {
                <div class="col">
                  <div class="monthly-target-card" [class.current-active-month]="m.isCurrentMonth">
                    <div class="d-flex justify-content-between align-items-center mb-2">
                      <div class="d-flex align-items-center gap-1">
                        <span class="month-title">{{ m.monthLabel || 'Tháng ' + m.month }}</span>
                        @if (m.isCurrentMonth) {
                          <span class="badge bg-primary text-white" style="font-size: 0.65rem"
                            >Hiện tại</span
                          >
                        }
                        @if (m.isPastMonth) {
                          <span class="badge bg-light text-muted border" style="font-size: 0.65rem">
                            <i class="bi bi-lock-fill"></i> Đã chốt
                          </span>
                        }
                      </div>
                      <span
                        class="monthly-status-badge"
                        [class]="'monthly-status-badge ' + (m.badgeClass || 'status-none')"
                      >
                        {{ m.statusText }}
                      </span>
                    </div>

                    <div class="mb-2">
                      <div class="d-flex justify-content-between small text-muted mb-1">
                        <span>Thực đạt:</span>
                        <strong class="text-dark"
                          >{{ m.actualRevenue ?? 0 | number: '1.0-0' }} đ</strong
                        >
                      </div>
                      <div class="d-flex justify-content-between small text-muted mb-1">
                        <span>Mục tiêu:</span>
                        @if (m.hasTarget) {
                          <span class="text-secondary fw-semibold"
                            >{{ m.targetAmount ?? 0 | number: '1.0-0' }} đ</span
                          >
                        } @else {
                          <span class="text-muted fst-italic">Chưa đặt</span>
                        }
                      </div>
                    </div>

                    <div class="monthly-progress-track mb-2">
                      <div
                        class="monthly-progress-fill"
                        [class.fill-success]="(m.achievedPercent ?? 0) >= 100"
                        [class.fill-good]="
                          (m.achievedPercent ?? 0) >= 70 && (m.achievedPercent ?? 0) < 100
                        "
                        [class.fill-progress]="(m.achievedPercent ?? 0) < 70"
                        [style.width.%]="m.achievedPercentClamped ?? 0"
                      ></div>
                    </div>

                    <div
                      class="d-flex justify-content-between align-items-center mt-2 pt-2 border-top"
                    >
                      <div>
                        @if (m.hasTarget) {
                          <span
                            class="monthly-pct-text fw-bold"
                            [class.text-success]="(m.achievedPercent ?? 0) >= 100"
                            [class.text-primary]="
                              (m.achievedPercent ?? 0) >= 70 && (m.achievedPercent ?? 0) < 100
                            "
                          >
                            {{ m.achievedPercent ?? 0 | number: '1.1-1' }}%
                          </span>
                        } @else {
                          <span class="monthly-pct-text text-muted">--</span>
                        }
                        <small class="text-muted d-block" style="font-size: 0.68rem"
                          >{{ m.ordersCount ?? 0 }} đơn</small
                        >
                      </div>

                      <div class="d-flex gap-1">
                        <button
                          type="button"
                          class="btn btn-sm btn-light border rounded-pill py-0 px-2 fw-semibold"
                          style="font-size: 0.72rem"
                          (click)="selectMonthYear(m.month, m.year)"
                        >
                          Xem
                        </button>
                        @if (!m.isPastMonth) {
                          <button
                            type="button"
                            class="btn btn-sm btn-outline-primary rounded-pill py-0 px-2 fw-semibold"
                            style="font-size: 0.72rem"
                            (click)="openTargetModal(m.month, m.year, m.targetAmount ?? 0)"
                          >
                            Sửa
                          </button>
                        }
                      </div>
                    </div>
                  </div>
                </div>
              }
            </div>
          </div>
        }
      }
    </div>

    <!-- MODAL 1: FILTER DATE -->
    @if (dateModalOpen()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="dateModalOpen.set(false)">
        <div class="modal-dialog modal-dialog-centered modal-sm" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg rounded-4">
            <div class="modal-header border-0 pb-0">
              <h6 class="modal-title fw-bold">Chọn ngày / kỳ xem báo cáo</h6>
              <button type="button" class="btn-close" (click)="dateModalOpen.set(false)"></button>
            </div>
            <div class="modal-body small">
              <label class="form-label fw-semibold">Ngày cụ thể</label>
              <input type="date" class="form-control" [(ngModel)]="filterDate" />
            </div>
            <div class="modal-footer border-0 pt-0">
              <button
                type="button"
                class="btn btn-outline-secondary btn-sm"
                (click)="clearDateFilter()"
              >
                Hôm nay
              </button>
              <button type="button" class="btn btn-primary btn-sm" (click)="applyDateFilter()">
                Áp dụng
              </button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- MODAL 2: TARGET SETTING -->
    @if (targetModalOpen()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="targetModalOpen.set(false)">
        <div class="modal-dialog modal-dialog-centered" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg rounded-4">
            <div class="modal-header border-0 pb-0">
              <h5 class="modal-title fw-bold">
                <i class="bi bi-sliders2 text-primary me-2"></i>Cấu hình mục tiêu doanh thu
              </h5>
              <button type="button" class="btn-close" (click)="targetModalOpen.set(false)"></button>
            </div>
            <form (ngSubmit)="saveTarget()">
              <div class="modal-body small">
                <div class="row g-2 mb-3">
                  <div class="col-6">
                    <label class="form-label fw-semibold">Tháng</label>
                    <select
                      name="targetMonth"
                      class="form-select"
                      [(ngModel)]="targetForm.targetMonth"
                    >
                      @for (m of months12; track m) {
                        <option [ngValue]="m">Tháng {{ m }}</option>
                      }
                    </select>
                  </div>
                  <div class="col-6">
                    <label class="form-label fw-semibold">Năm</label>
                    <input
                      type="number"
                      name="targetYear"
                      class="form-control"
                      [(ngModel)]="targetForm.targetYear"
                    />
                  </div>
                </div>
                <div class="mb-3">
                  <label class="form-label fw-semibold">Chỉ tiêu doanh thu (VNĐ)</label>
                  <input
                    type="number"
                    name="monthlyTarget"
                    class="form-control"
                    min="0"
                    step="1000000"
                    [(ngModel)]="targetForm.monthlyTarget"
                    required
                  />
                </div>
                <div>
                  <label class="form-label fw-semibold">Ghi chú nổi bật</label>
                  <input
                    type="text"
                    name="highlightNote"
                    class="form-control"
                    [(ngModel)]="targetForm.highlightNote"
                    placeholder="VD: Chiến dịch ra mắt BST Thu-Đông..."
                  />
                </div>
              </div>
              <div class="modal-footer border-0 pt-0">
                <button
                  type="button"
                  class="btn btn-outline-secondary btn-sm"
                  (click)="targetModalOpen.set(false)"
                >
                  Hủy
                </button>
                <button type="submit" class="btn btn-primary btn-sm px-3">Lưu mục tiêu</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    }

    <!-- MODAL 3: PENDING ORDERS QUICK APPROVAL -->
    @if (pendingModalOpen()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="pendingModalOpen.set(false)">
        <div class="modal-dialog modal-dialog-centered modal-lg" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg rounded-4">
            <div class="modal-header border-bottom">
              <h5 class="modal-title fw-bold">
                <i class="bi bi-clock-history text-warning me-2"></i>Đơn hàng đang chờ xác nhận ({{
                  data()?.pendingOrders?.length ?? 0
                }})
              </h5>
              <button
                type="button"
                class="btn-close"
                (click)="pendingModalOpen.set(false)"
              ></button>
            </div>
            <div class="modal-body p-3" style="max-height: 420px; overflow-y: auto">
              @for (po of data()?.pendingOrders || []; track po.id) {
                <div
                  class="border rounded-3 p-3 mb-2 d-flex justify-content-between align-items-center gap-2"
                >
                  <div>
                    <a
                      [routerLink]="['/admin/orders', po.id]"
                      class="fw-bold font-monospace text-primary text-decoration-none"
                    >
                      #{{ po.orderCode }}
                    </a>
                    <div class="small text-muted">
                      {{ po.recipientName }} • {{ po.totalAmount | number: '1.0-0' }} đ
                    </div>
                  </div>
                  <div class="d-flex gap-2">
                    <button
                      type="button"
                      class="btn btn-success btn-sm"
                      [disabled]="!po.canConfirm"
                      (click)="quickConfirm(po.id)"
                    >
                      <i class="bi bi-check-lg me-1"></i>{{ po.canConfirm ? 'Duyệt' : 'Chờ thanh toán ví' }}
                    </button>
                    <button
                      type="button"
                      class="btn btn-outline-danger btn-sm"
                      (click)="quickCancel(po.id)"
                    >
                      <i class="bi bi-x-lg me-1"></i>Hủy
                    </button>
                  </div>
                </div>
              }
            </div>
            <div class="modal-footer border-top">
              <button
                type="button"
                class="btn btn-outline-secondary btn-sm"
                (click)="pendingModalOpen.set(false)"
              >
                Đóng
              </button>
              @if (confirmableCount() > 0) {
                <button type="button" class="btn btn-success btn-sm" (click)="confirmAll()">
                  <i class="bi bi-check2-all me-1"></i>Duyệt {{ confirmableCount() }} đơn đủ điều kiện
                </button>
              }
            </div>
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

  @ViewChild('dashboardChartEl') dashboardChartEl?: ElementRef<HTMLDivElement>;
  private chartInstance: { destroy(): void } | null = null;

  readonly months12 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  readonly currentMonth = new Date().getMonth() + 1;
  readonly currentYear = new Date().getFullYear();

  filterDate = '';
  selectedMonth: number | undefined;
  selectedYear: number | undefined;

  readonly loading = signal(true);
  readonly exporting = signal(false);
  readonly data = signal<any>(null);
  readonly confirmableCount = computed(() =>
    (this.data()?.pendingOrders ?? []).filter((o: { canConfirm: boolean }) => o.canConfirm).length
  );

  readonly chartGrain = signal<ChartGrain>('today');
  readonly pipelineGrain = signal<PipelineGrain>('today');
  readonly todayStatusFilter = signal<'ALL' | 'PENDING' | 'CONFIRMED'>('ALL');
  readonly selectedHour = signal<number | null>(null);

  readonly dateModalOpen = signal(false);
  readonly targetModalOpen = signal(false);
  readonly pendingModalOpen = signal(false);

  targetForm = {
    monthlyTarget: 0,
    highlightNote: '',
    targetMonth: this.currentMonth,
    targetYear: this.currentYear,
  };

  readonly filteredTodayOrders = computed<any[]>(() => {
    const orders: any[] = this.data()?.todayOrders || [];
    const status = this.todayStatusFilter();
    const hour = this.selectedHour();
    return orders.filter((ord) => {
      const hourOk = hour === null || Number(ord.hourSlot) === hour;
      if (!hourOk) return false;
      if (status === 'PENDING') return ord.isPending || ord.status === 'PENDING';
      if (status === 'CONFIRMED')
        return ['CONFIRMED', 'SHIPPING', 'COMPLETED', 'PROCESSING', 'DELIVERED'].includes(
          ord.status,
        );
      return true;
    });
  });

  readonly activePipeline = computed<any>(() => {
    const d = this.data();
    if (!d) return {};
    switch (this.pipelineGrain()) {
      case 'week':
        return d.weekPipeline || {};
      case 'month':
        return d.monthPipeline || {};
      case 'year':
        return d.yearPipeline || {};
      case 'all':
        return d.allPipeline || {};
      default:
        return d.todayPipeline || {};
    }
  });

  readonly pipelineLabel = computed(() => {
    const d = this.data();
    switch (this.pipelineGrain()) {
      case 'week':
        return '7 ngày qua';
      case 'month':
        return `Tháng ${d?.targetMonth ?? this.currentMonth}`;
      case 'year':
        return `Năm ${d?.selectedYear ?? this.currentYear}`;
      case 'all':
        return 'Toàn bộ';
      default:
        return 'Hôm nay';
    }
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.admin
      .getDashboard({
        date: this.filterDate || undefined,
        month: this.selectedMonth,
        year: this.selectedYear,
      })
      .subscribe({
        next: (res) => {
          this.data.set(res);
          this.selectedYear = res.selectedYear ?? this.currentYear;
          this.loading.set(false);
          setTimeout(() => void this.renderChart(), 0);
        },
        error: () => {
          this.loading.set(false);
          this.toast.error('Không thể tải dữ liệu Dashboard.');
        },
      });
  }

  switchChartGrain(grain: ChartGrain): void {
    this.chartGrain.set(grain);
    if (grain !== 'today') {
      this.selectedHour.set(null);
    }
    setTimeout(() => void this.renderChart(), 0);
  }

  private async renderChart(): Promise<void> {
    const d = this.data();
    if (!d || !isPlatformBrowser(this.platformId) || !this.dashboardChartEl?.nativeElement) return;
    this.chartInstance?.destroy();
    const ApexCharts = (await import('apexcharts')).default;

    const grain = this.chartGrain();
    let options: any;

    if (grain === 'today') {
      const labels = d.hourlyLabels || [];
      options = {
        chart: {
          type: 'bar',
          height: 245,
          toolbar: { show: false },
          events: {
            dataPointSelection: (
              _e: unknown,
              _ctx: unknown,
              config: { dataPointIndex: number },
            ) => {
              const idx = config.dataPointIndex;
              if (idx >= 0) {
                this.selectedHour.set(this.selectedHour() === idx ? null : idx);
              }
            },
          },
        },
        series: [
          { name: 'Đơn phát sinh', data: d.hourlyOrders || [] },
          { name: 'Đã xử lý', data: d.hourlyConfirmedOrders || [] },
          { name: 'Chờ duyệt', data: d.hourlyPendingOrders || [] },
        ],
        xaxis: { categories: labels },
        colors: ['#4f46e5', '#10b981', '#f59e0b'],
        plotOptions: { bar: { borderRadius: 4, columnWidth: '60%' } },
        dataLabels: { enabled: false },
        legend: { show: false },
      };
    } else if (grain === 'week') {
      options = {
        chart: { type: 'area', height: 245, toolbar: { show: false } },
        series: [{ name: 'Doanh thu (VNĐ)', data: d.weeklyRevenues || [] }],
        xaxis: { categories: d.weeklyLabels || [] },
        colors: ['#4f46e5'],
        stroke: { curve: 'smooth', width: 2.5 },
        fill: { type: 'gradient', gradient: { opacityFrom: 0.35, opacityTo: 0.05 } },
        dataLabels: { enabled: false },
      };
    } else {
      options = {
        chart: { type: 'area', height: 245, toolbar: { show: false } },
        series: [{ name: 'Doanh thu (VNĐ)', data: d.chartRevenues || [] }],
        xaxis: { categories: d.chartLabels || [] },
        colors: ['#4f46e5'],
        stroke: { curve: 'smooth', width: 2.5 },
        fill: { type: 'gradient', gradient: { opacityFrom: 0.35, opacityTo: 0.05 } },
        dataLabels: { enabled: false },
      };
    }

    const chart = new ApexCharts(this.dashboardChartEl.nativeElement, options);
    await chart.render();
    this.chartInstance = chart;
  }

  applyDateFilter(): void {
    this.selectedMonth = undefined;
    this.selectedYear = undefined;
    this.dateModalOpen.set(false);
    this.load();
  }

  clearDateFilter(): void {
    this.filterDate = '';
    this.selectedMonth = undefined;
    this.selectedYear = undefined;
    this.dateModalOpen.set(false);
    this.load();
  }

  selectYear(year: number): void {
    this.selectedYear = year;
    this.filterDate = '';
    this.load();
  }

  selectMonthYear(month: number, year: number): void {
    this.selectedMonth = month;
    this.selectedYear = year;
    this.filterDate = '';
    this.load();
  }

  openTargetModal(month?: number, year?: number, amount?: number): void {
    const d = this.data();
    this.targetForm = {
      monthlyTarget: amount ?? d?.monthlyTarget ?? 0,
      highlightNote: d?.peakMonthNote ?? '',
      targetMonth: month ?? d?.targetMonth ?? this.currentMonth,
      targetYear: year ?? d?.targetYear ?? this.currentYear,
    };
    this.targetModalOpen.set(true);
  }

  saveTarget(): void {
    this.admin
      .updateDashboardTarget({
        monthlyTarget: this.targetForm.monthlyTarget,
        highlightNote: this.targetForm.highlightNote,
        targetMonth: this.targetForm.targetMonth,
        targetYear: this.targetForm.targetYear,
      })
      .subscribe({
        next: () => {
          this.targetModalOpen.set(false);
          this.toast.success('Đã cập nhật mục tiêu doanh thu.');
          this.load();
        },
        error: (err: HttpErrorResponse) =>
          this.toast.error((err.error as ApiErrorResponse)?.message || 'Không thể lưu mục tiêu.'),
      });
  }

  exportReport(): void {
    this.exporting.set(true);
    const year = this.data()?.targetYear ?? this.currentYear;
    const month = this.data()?.targetMonth ?? this.currentMonth;
    const prefix = String(year) + '-' + String(month).padStart(2, '0');
    const lastDay = new Date(year, month, 0).getDate();
    this.admin.exportStatisticsExcel(prefix + '-01', prefix + '-' + lastDay).subscribe({
      next: (blob) => {
        this.exporting.set(false);
        if (isPlatformBrowser(this.platformId)) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `fashionshop-report-${prefix}.xlsx`;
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
        this.pendingModalOpen.set(false);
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
