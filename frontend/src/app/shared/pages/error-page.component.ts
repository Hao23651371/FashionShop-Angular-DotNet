import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

const ERROR_CONFIG: Record<string, { code: string; title: string; desc: string }> = {
  '403': {
    code: '403',
    title: 'Không có quyền truy cập',
    desc: 'Tài khoản của bạn không được cấp quyền vào khu vực này.',
  },
  '404': {
    code: '404',
    title: 'Không tìm thấy trang',
    desc: 'Trang hoặc sản phẩm bạn đang tìm không tồn tại hoặc đã bị ẩn.',
  },
  '500': {
    code: '500',
    title: 'Lỗi hệ thống',
    desc: 'Đã xảy ra sự cố tạm thời. Vui lòng thử lại sau giây lát.',
  },
};

@Component({
  selector: 'app-error-page',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="min-vh-100 d-flex align-items-center justify-content-center bg-light p-4">
      <div class="text-center custom-card p-5" style="max-width: 480px; width: 100%">
        <div class="display-2 fw-bold brand-font mb-2">{{ info().code }}</div>
        <h2 class="h4 fw-bold mb-2">{{ info().title }}</h2>
        <p class="text-muted mb-4">{{ info().desc }}</p>
        <a routerLink="/" class="btn btn-dark-custom">
          <i class="bi bi-arrow-left me-2"></i>Quay về trang chủ
        </a>
      </div>
    </div>
  `,
})
export class ErrorPageComponent {
  private readonly route = inject(ActivatedRoute);

  readonly info = computed(() => {
    const code = String(this.route.snapshot.data['code'] ?? '404');
    return ERROR_CONFIG[code] ?? ERROR_CONFIG['404'];
  });
}
