import { DecimalPipe } from '@angular/common';
import { Component, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProductCardDto } from '../../core/models/api.models';
import { resolveColorHex } from '../../core/utils/color-swatch.util';

@Component({
  selector: 'app-product-card',
  standalone: true,
  imports: [RouterLink, DecimalPipe],
  template: `
    <div class="product-card-wrap h-100">
      <a class="product-card" [routerLink]="['/shop', product().id]">
        <div class="product-thumb">
          <i class="bi bi-image"></i>
          @if (product().imageUrl && !imgFailed()) {
            <img
              [src]="product().imageUrl!"
              [alt]="product().name"
              loading="lazy"
              (error)="imgFailed.set(true)"
            />
          }

          @if (product().soldOut) {
            <span class="product-badge soldout">HẾT HÀNG</span>
          } @else if (product().onSale && product().discountPercent > 0) {
            <span class="product-badge">-{{ product().discountPercent }}%</span>
          }
        </div>

        <div class="product-info">
          <span class="product-category">{{ product().categoryName }}</span>
          <h3 class="product-name">{{ product().name }}</h3>
          <div class="product-price">
            @if (product().onSale && product().salePrice !== null) {
              <span class="now sale">{{ product().salePrice | number: '1.0-0' }} ₫</span>
              <span class="old">{{ product().price | number: '1.0-0' }} ₫</span>
            } @else {
              <span class="now">{{ product().price | number: '1.0-0' }} ₫</span>
            }
          </div>
          @if (product().colors.length > 0) {
            <div class="product-colors">
              @for (c of product().colors; track c.name) {
                <span class="color-dot" [style.background]="colorHex(c.name, c.hex)" [title]="c.name"></span>
              }
            </div>
          }
        </div>
      </a>

      @if (showWishlistBtn()) {
        <button
          type="button"
          class="product-wishlist-btn"
          [attr.aria-label]="wishlisted() ? 'Bỏ yêu thích' : 'Yêu thích'"
          (click)="onToggleWishlist($event)"
        >
          <i
            class="bi"
            [class.bi-heart-fill]="wishlisted()"
            [class.text-danger]="wishlisted()"
            [class.bi-heart]="!wishlisted()"
          ></i>
        </button>
      }
    </div>
  `,
})
export class ProductCardComponent {
  readonly product = input.required<ProductCardDto>();
  readonly wishlisted = input<boolean>(false);
  readonly showWishlistBtn = input<boolean>(false);
  readonly wishlistToggle = output<number>();
  readonly imgFailed = signal(false);

  colorHex(name: string, hex?: string | null): string {
    return resolveColorHex(name, hex);
  }

  onToggleWishlist(e: Event): void {
    e.preventDefault();
    e.stopPropagation();
    this.wishlistToggle.emit(this.product().id);
  }
}
