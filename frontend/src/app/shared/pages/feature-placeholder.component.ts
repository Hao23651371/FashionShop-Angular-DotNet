import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

@Component({
  selector: 'app-feature-placeholder',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="container py-5">
      <div class="custom-card p-5 text-center mx-auto" style="max-width: 640px">
        <span class="badge bg-dark-subtle text-dark mb-3 px-3 py-2 rounded-pill">
          FashionShop Atelier • Angular 21
        </span>
        <h1 class="h3 fw-bold mb-2">{{ title }}</h1>
        <p class="text-muted mb-4">
          Khung định tuyến, xác thực JWT và giao diện Atelier đã sẵn sàng. Nội dung màn hình này sẽ được hoàn thiện ở Phase tiếp theo theo đúng hợp đồng <code>docs/api-contract.md</code>.
        </p>
        <div class="d-flex justify-content-center gap-2 flex-wrap">
          <a routerLink="/" class="btn btn-dark-custom btn-sm">Trang chủ</a>
          <a routerLink="/shop" class="btn btn-outline-dark btn-sm">Cửa hàng</a>
          <a routerLink="/login" class="btn btn-outline-secondary btn-sm">Đăng nhập</a>
        </div>
      </div>
    </div>
  `,
})
export class FeaturePlaceholderComponent {
  private readonly route = inject(ActivatedRoute);
  readonly title: string = this.route.snapshot.data['title'] ?? 'FashionShop';
}
