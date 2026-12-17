import { Component, HostListener, inject } from '@angular/core';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';

@Component({
  selector: 'app-confirm-modal',
  standalone: true,
  styles: [
    `
      .cf-overlay {
        position: fixed;
        inset: 0;
        background: rgba(18, 18, 18, 0.55);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 2000;
        padding: 16px;
        animation: cfFade 0.15s ease;
      }
      .cf-box {
        background: #ffffff;
        width: 100%;
        max-width: 420px;
        padding: 28px 26px 22px;
        text-align: center;
        border-top: 3px solid #b02a37;
        box-shadow: 0 18px 50px rgba(0, 0, 0, 0.25);
        animation: cfPop 0.18s ease;
      }
      .cf-icon {
        width: 54px;
        height: 54px;
        margin: 0 auto 14px;
        border-radius: 50%;
        background: #fbeaec;
        color: #b02a37;
        display: grid;
        place-items: center;
        font-size: 1.6rem;
      }
      .cf-title {
        font-family: 'Playfair Display', serif;
        font-size: 1.3rem;
        margin: 0 0 8px;
        color: #121212;
      }
      .cf-message {
        font-size: 0.9rem;
        color: #555555;
        line-height: 1.55;
        margin: 0 0 22px;
      }
      .cf-actions {
        display: flex;
        gap: 10px;
      }
      .cf-btn {
        flex: 1;
        padding: 11px 12px;
        font-size: 0.75rem;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        font-weight: 600;
        cursor: pointer;
        border: 1px solid #121212;
        background: #ffffff;
        color: #121212;
      }
      .cf-btn:hover {
        background: #f5f5f5;
      }
      .cf-btn.danger {
        background: #b02a37;
        border-color: #b02a37;
        color: #ffffff;
      }
      .cf-btn.danger:hover {
        background: #8f1f2b;
        border-color: #8f1f2b;
      }
      @keyframes cfFade {
        from {
          opacity: 0;
        }
        to {
          opacity: 1;
        }
      }
      @keyframes cfPop {
        from {
          transform: translateY(8px) scale(0.97);
          opacity: 0;
        }
        to {
          transform: none;
          opacity: 1;
        }
      }
    `,
  ],
  template: `
    @if (dialog.state(); as modal) {
      <div
        class="cf-overlay"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cfTitle"
        (click)="onOverlayClick($event)"
      >
        <div class="cf-box">
          <div class="cf-icon"><i class="bi bi-exclamation-triangle"></i></div>
          <h3 class="cf-title" id="cfTitle">{{ modal.title || 'Xác nhận' }}</h3>
          <p class="cf-message">{{ modal.message }}</p>
          <div class="cf-actions">
            <button type="button" class="cf-btn" (click)="dialog.close(false)">
              {{ modal.cancelText || 'Quay lại' }}
            </button>
            <button type="button" class="cf-btn danger" (click)="dialog.close(true)">
              {{ modal.confirmText || 'Đồng ý' }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmModalComponent {
  readonly dialog = inject(ConfirmDialogService);

  onOverlayClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.dialog.close(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.dialog.state()) {
      this.dialog.close(false);
    }
  }
}
