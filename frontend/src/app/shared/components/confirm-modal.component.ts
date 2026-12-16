import { Component, inject } from '@angular/core';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';

@Component({
  selector: 'app-confirm-modal',
  standalone: true,
  template: `
    @if (dialog.state(); as modal) {
      <div class="modal-backdrop fade show" style="z-index: 1080"></div>
      <div
        class="modal fade show d-block"
        tabindex="-1"
        role="dialog"
        aria-modal="true"
        style="z-index: 1085"
      >
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content border-0 shadow-lg rounded-3">
            <div class="modal-header border-bottom-0 pb-0">
              <h5 class="modal-title fw-bold">{{ modal.title }}</h5>
              <button
                type="button"
                class="btn-close"
                aria-label="Đóng"
                (click)="dialog.close(false)"
              ></button>
            </div>
            <div class="modal-body text-secondary">
              {{ modal.message }}
            </div>
            <div class="modal-footer border-top-0 pt-0">
              <button
                type="button"
                class="btn btn-outline-secondary btn-sm px-3"
                (click)="dialog.close(false)"
              >
                {{ modal.cancelText }}
              </button>
              <button
                type="button"
                class="btn btn-sm px-3"
                [class.btn-danger]="modal.variant === 'danger'"
                [class.btn-primary]="modal.variant === 'primary'"
                [class.btn-dark]="modal.variant === 'dark' || !modal.variant"
                (click)="dialog.close(true)"
              >
                {{ modal.confirmText }}
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmModalComponent {
  readonly dialog = inject(ConfirmDialogService);
}
