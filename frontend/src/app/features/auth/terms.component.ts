import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-terms',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="container py-5" style="max-width: 820px">
      <div class="custom-card p-4 p-md-5">
        <div class="d-flex justify-content-between align-items-center mb-4">
          <h1 class="h3 fw-bold brand-font mb-0">Điều khoản, Chính sách &amp; Hỗ trợ</h1>
          <a routerLink="/" class="btn btn-outline-dark btn-sm rounded-pill">Về trang chủ</a>
        </div>

        <section class="mb-4">
          <h2 class="h5 fw-bold">1. Điều khoản sử dụng</h2>
          <p class="text-muted small">
            Khi đăng ký tài khoản và mua sắm tại FashionShop Studio &amp; Atelier, khách hàng cam kết cung cấp thông tin chính xác về họ tên, email, số điện thoại và địa chỉ giao hàng.
          </p>
        </section>

        <section class="mb-4">
          <h2 class="h5 fw-bold">2. Chính sách đổi trả &amp; giao hàng</h2>
          <ul class="text-muted small">
            <li>Hỗ trợ đổi size/sản phẩm trong vòng 7 ngày kể từ ngày nhận hàng (còn nguyên tem mác, chưa qua sử dụng).</li>
            <li>Đơn hàng có thể tự hủy khi đang ở trạng thái <strong>Chờ xác nhận (PENDING)</strong>.</li>
            <li>Hỗ trợ thanh toán COD, chuyển khoản VietQR và Ví điện tử (hạn thanh toán 10 phút).</li>
          </ul>
        </section>

        <section>
          <h2 class="h5 fw-bold">3. Liên hệ hỗ trợ</h2>
          <p class="text-muted small mb-0">
            Địa chỉ: 12 Nguyễn Văn Bảo, P.4, Q. Gò Vấp, TP.HCM • Hotline: <strong>1900 6868</strong> • Email: atelier&#64;fashionshop.vn
          </p>
        </section>
      </div>
    </div>
  `,
})
export class TermsComponent {}
