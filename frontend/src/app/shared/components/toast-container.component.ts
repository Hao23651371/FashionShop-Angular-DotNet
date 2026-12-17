import { Component, inject } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  styleUrl: './toast-container.component.css',
  template: `
    <div
      class="toast-container position-fixed top-0 end-0 p-3"
      style="z-index: 1090"
      aria-live="polite"
      aria-atomic="true"
    >
      @for (toast of toastService.toasts(); track toast.id) {
        @if (toast.type === 'login') {
          <div id="loginSuccessToast" class="fs-login-toast" role="alert" aria-live="polite">
            <div class="fs-toast-body">
              <div class="fs-toast-icon">
                <i class="bi bi-check-circle-fill"></i>
              </div>
              <div class="fs-toast-content">
                <div class="fs-toast-title">{{ toast.title }}</div>
                <div class="fs-toast-desc">{{ toast.message }}</div>
              </div>
              <button
                type="button"
                class="fs-toast-close"
                (click)="toastService.dismiss(toast.id)"
                aria-label="Đóng"
              >
                &times;
              </button>
            </div>
            <div class="fs-toast-progress">
              <div class="fs-toast-progress-bar"></div>
            </div>
          </div>
        } @else {
          <div
            class="toast show align-items-center border-0 shadow mb-2"
            [class.text-bg-success]="toast.type === 'success'"
            [class.text-bg-danger]="toast.type === 'danger'"
            [class.text-bg-warning]="toast.type === 'warning'"
            [class.text-bg-dark]="toast.type === 'info'"
            role="alert"
          >
            <div class="d-flex">
              <div class="toast-body">
                @if (toast.title) {
                  <strong class="d-block mb-1">{{ toast.title }}</strong>
                }
                {{ toast.message }}
              </div>
              <button
                type="button"
                class="btn-close btn-close-white me-2 m-auto"
                aria-label="Đóng"
                (click)="toastService.dismiss(toast.id)"
              ></button>
            </div>
          </div>
        }
      }
    </div>
  `,
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);
}
