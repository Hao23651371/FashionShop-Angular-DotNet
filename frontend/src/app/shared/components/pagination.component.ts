import { Component, computed, input, output } from '@angular/core';

@Component({
  selector: 'app-pagination',
  standalone: true,
  template: `
    @if (totalPages() > 1) {
      <nav aria-label="Phân trang">
        <ul class="pagination pagination-sm justify-content-center mb-0 gap-1">
          <li class="page-item" [class.disabled]="page() <= 1">
            <button
              type="button"
              class="page-link rounded"
              [disabled]="page() <= 1"
              (click)="goTo(page() - 1)"
            >
              <i class="bi bi-chevron-left"></i>
            </button>
          </li>

          @for (p of pages(); track p) {
            <li class="page-item" [class.active]="p === page()">
              <button type="button" class="page-link rounded" (click)="goTo(p)">
                {{ p }}
              </button>
            </li>
          }

          <li class="page-item" [class.disabled]="page() >= totalPages()">
            <button
              type="button"
              class="page-link rounded"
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
    const start = Math.max(1, current - 2);
    const end = Math.min(total, start + 4);
    const list: number[] = [];
    for (let i = start; i <= end; i++) {
      list.push(i);
    }
    return list;
  });

  goTo(target: number): void {
    if (target >= 1 && target <= this.totalPages() && target !== this.page()) {
      this.pageChange.emit(target);
    }
  }
}
