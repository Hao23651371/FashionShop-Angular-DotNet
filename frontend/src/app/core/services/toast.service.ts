import { Injectable, signal } from '@angular/core';

export type ToastType = 'login' | 'success' | 'danger' | 'warning' | 'info';

export interface ToastItem {
  id: number;
  type: ToastType;
  title?: string;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  private readonly _toasts = signal<ToastItem[]>([]);
  readonly toasts = this._toasts.asReadonly();

  show(message: string, type: ToastType = 'info', durationMs = 3000, title?: string): void {
    const id = this.nextId++;
    this._toasts.update((list) => [...list, { id, type, title, message }]);

    if (durationMs > 0) {
      setTimeout(() => this.dismiss(id), durationMs);
    }
  }

  success(message: string, durationMs = 3000, title?: string): void {
    this.show(message, 'success', durationMs, title);
  }

  error(message: string, durationMs = 4500, title?: string): void {
    this.show(message, 'danger', durationMs, title);
  }

  warning(message: string, durationMs = 4000, title?: string): void {
    this.show(message, 'warning', durationMs, title);
  }

  info(message: string, durationMs = 3000, title?: string): void {
    this.show(message, 'info', durationMs, title);
  }

  dismiss(id: number): void {
    this._toasts.update((list) => list.filter((t) => t.id !== id));
  }
}
