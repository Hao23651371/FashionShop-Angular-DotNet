import { Component, computed, input, output } from '@angular/core';

@Component({
  selector: 'app-pagination',
  standalone: true,
  template: `
    @if (totalPages() > 1) {
      <nav class="home-pagination" aria-label="Phân trang">
        <ul class="pagination justify-content-center">
          <li class="page-item" [class.disabled]="page() <= 1">
            <button
              type="button"
              class="page-link"
              aria-label="Trang trước"
              [disabled]="page() <= 1"
              (click)="goTo(page() - 1)"
            >
              <i class="bi bi-chevron-left"></i>
            </button>
          </li>

          @for (p of pages(); track p) {
            <li class="page-item" [class.active]="p === page()">
              <button type="button" class="page-link" (click)="goTo(p)">
                {{ p }}
              </button>
            </li>
          }

          <li class="page-item" [class.disabled]="page() >= totalPages()">
            <button
              type="button"
              class="page-link"
              aria-label="Trang sau"
              [disabled]="page() >= totalPages()"
              (click)="goTo(page() + 1)"
            >
              <i class="bi bi-chevron-right"></i>
            </button>
          </li>
        </ul>
      </nav>
    }
  `,
})
export class PaginationComponent {
  readonly page = input.required<number>();
  readonly totalPages = input.required<number>();
  readonly pageChange = output<number>();

  readonly pages = computed(() => {
    const total = this.totalPages();
    const current = this.page();
    const list: number[] = [];
    for (let i = 1; i <= total; i++) {
      if (total <= 7 || (i >= current - 2 && i <= current + 2) || i === 1 || i === total) {
        list.push(i);
      }
    }
    return list;
  });

  goTo(target: number): void {
    if (target >= 1 && target <= this.totalPages() && target !== this.page()) {
      this.pageChange.emit(target);
    }
  }
}
