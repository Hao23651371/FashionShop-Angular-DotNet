import { DecimalPipe } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProductCardDto } from '../../core/models/api.models';

@Component({
  selector: 'app-product-card',
  standalone: true,
  imports: [RouterLink, DecimalPipe],
  template: `
    <div class="custom-card h-100 d-flex flex-column overflow-hidden position-relative">
      <!-- Image Area -->
      <a [routerLink]="['/shop', product().id]" class="d-block position-relative bg-light overflow-hidden" style="aspect-ratio: 3/4">
        <img
          [src]="product().imageUrl || '/images/logo.png'"
          [alt]="product().name"
          class="w-100 h-100 object-fit-cover"
          loading="lazy"
        />

        @if (product().onSale && product().discountPercent > 0) {
          <span class="badge bg-danger position-absolute top-0 start-0 m-2 px-2 py-1">
            -{{ product().discountPercent }}%
          </span>
        }

        @if (product().soldOut) {
          <div class="position-absolute inset-0 top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
               style="background: rgba(0,0,0,0.45)">
            <span class="badge bg-dark text-uppercase px-3 py-2">Hết hàng</span>
          </div>
        }
      </a>

      <!-- Wishlist Action Button -->
      @if (showWishlistBtn()) {
        <button
          type="button"
          class="btn btn-light btn-sm rounded-circle shadow-sm position-absolute top-0 end-0 m-2"
          style="width: 34px; height: 34px"
          [attr.aria-label]="wishlisted() ? 'Bỏ yêu thích' : 'Yêu thích'"
          (click)="wishlistToggle.emit(product().id)"
        >
          <i class="bi" [class.bi-heart-fill]="wishlisted()" [class.text-danger]="wishlisted()" [class.bi-heart]="!wishlisted()"></i>
        </button>
      }

      <!-- Content -->
      <div class="p-3 d-flex flex-column flex-grow-1">
        <small class="text-uppercase text-muted" style="font-size: 0.7rem; letter-spacing: 0.08em">
          {{ product().categoryName }}
        </small>
        <a
          [routerLink]="['/shop', product().id]"
          class="fw-semibold text-dark text-decoration-none mt-1 mb-2 text-truncate"
          [title]="product().name"
        >
          {{ product().name }}
        </a>

        <!-- Color swatches -->
        @if (product().colors.length > 0) {
          <div class="d-flex align-items-center gap-1 mb-2">
            @for (c of product().colors.slice(0, 5); track c.name) {
              <span
                class="rounded-circle border"
                [style.backgroundColor]="c.hex"
                [title]="c.name"
                style="width: 14px; height: 14px; display: inline-block"
              ></span>
            }
          </div>
        }

        <div class="mt-auto d-flex align-items-baseline gap-2">
          @if (product().onSale && product().salePrice !== null) {
            <span class="fw-bold text-danger">{{ product().salePrice | number: '1.0-0' }}đ</span>
            <span class="text-muted text-decoration-line-through small">{{ product().price | number: '1.0-0' }}đ</span>
          } @else {
            <span class="fw-bold text-dark">{{ product().price | number: '1.0-0' }}đ</span>
          }
        </div>
      </div>
    </div>
  `,
})
export class ProductCardComponent {
  readonly product = input.required<ProductCardDto>();
  readonly wishlisted = input<boolean>(false);
  readonly showWishlistBtn = input<boolean>(true);
  readonly wishlistToggle = output<number>();
}
