import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, OnDestroy, PLATFORM_ID, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { API_CONFIG } from '../../core/config/api.config';

interface ChatProductCard {
  id: number;
  name: string;
  categoryName: string;
  imageUrl: string | null;
  onSale: boolean;
  discountPercent: number;
  totalStock: number;
  currentPriceFormatted: string;
  priceFormatted?: string;
}

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  products?: ChatProductCard[];
}

@Component({
  selector: 'app-chatbot-widget',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <!-- Floating Trigger -->
    <button
      type="button"
      class="btn btn-dark rounded-circle shadow-lg position-fixed d-flex align-items-center justify-content-center"
      style="bottom: 24px; right: 24px; width: 56px; height: 56px; z-index: 1060"
      aria-label="Mở trợ lý thời trang AI"
      (click)="toggleOpen()"
    >
      <i class="bi fs-4" [class.bi-chat-dots-fill]="!open()" [class.bi-x-lg]="open()"></i>
    </button>

    <!-- Chat Panel -->
    @if (open()) {
      <div
        class="card border-0 shadow-lg rounded-4 position-fixed d-flex flex-column overflow-hidden"
        style="bottom: 92px; right: 24px; width: 370px; max-width: calc(100vw - 32px); height: 520px; z-index: 1060"
      >
        <div class="bg-dark text-white p-3 d-flex justify-content-between align-items-center">
          <div>
            <div class="fw-bold small">Trợ lý Phong cách Atelier AI</div>
            <small class="text-white-50" style="font-size: 0.72rem">Tư vấn phối đồ, chọn size &amp; tìm sản phẩm</small>
          </div>
          <button type="button" class="btn-close btn-close-white btn-sm" (click)="close()"></button>
        </div>

        <div class="flex-grow-1 p-3 overflow-auto bg-light d-flex flex-column gap-2">
          @for (msg of messages(); track msg.id) {
            <div class="d-flex flex-column" [class.align-items-end]="msg.role === 'user'" [class.align-items-start]="msg.role === 'assistant'">
              <div
                class="p-2 px-3 rounded-3 small"
                style="max-width: 88%; white-space: pre-wrap"
                [class.bg-dark]="msg.role === 'user'"
                [class.text-white]="msg.role === 'user'"
                [class.bg-white]="msg.role === 'assistant'"
                [class.border]="msg.role === 'assistant'"
              >
                {{ msg.content || (streaming() && msg.role === 'assistant' ? '...' : '') }}
              </div>

              @if (msg.products && msg.products.length > 0) {
                <div class="d-flex flex-column gap-2 mt-2" style="width: 88%">
                  @for (p of msg.products; track p.id) {
                    <a
                      [routerLink]="['/shop', p.id]"
                      class="bg-white border rounded-3 p-2 d-flex gap-2 align-items-center text-decoration-none text-dark shadow-sm"
                    >
                      <img [src]="p.imageUrl || '/images/logo.png'" [alt]="p.name" class="rounded object-fit-cover" style="width: 44px; height: 54px" />
                      <div class="min-w-0 small">
                        <div class="fw-semibold text-truncate">{{ p.name }}</div>
                        <div class="text-danger fw-bold">{{ p.currentPriceFormatted }}</div>
                      </div>
                    </a>
                  }
                </div>
              }
            </div>
          }
        </div>

        <form class="p-2 bg-white border-top d-flex gap-2" (ngSubmit)="send()">
          <input
            type="text"
            name="chatInput"
            class="form-control form-control-sm"
            maxlength="500"
            [ngModel]="inputText()"
            (ngModelChange)="inputText.set($event)"
            placeholder="Hỏi size (vd: Nam 1m72 70kg), phối đồ..."
            [disabled]="streaming()"
          />
          <button type="submit" class="btn btn-dark btn-sm px-3" [disabled]="streaming() || !inputText().trim()">
            <i class="bi bi-send"></i>
          </button>
        </form>
      </div>
    }
  `,
})
export class ChatbotWidgetComponent implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);

  readonly open = signal(false);
  readonly inputText = signal('');
  readonly streaming = signal(false);
  readonly messages = signal<ChatMessage[]>([
    {
      id: 1,
      role: 'assistant',
      content:
        'Xin chào! Mình là Trợ lý AI của FashionShop Atelier. Bạn cần tư vấn chọn size, tìm đồ theo ngân sách hay phối đồ cho sự kiện nào ạ?',
    },
  ]);

  private nextId = 2;
  private abortController: AbortController | null = null;

  toggleOpen(): void {
    if (this.open()) this.close();
    else this.open.set(true);
  }

  close(): void {
    this.abortController?.abort();
    this.abortController = null;
    this.streaming.set(false);
    this.open.set(false);
  }

  async send(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    const text = this.inputText().trim().slice(0, 500);
    if (!text || this.streaming()) return;

    const history = this.messages()
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 400) }));

    const userMsg: ChatMessage = { id: this.nextId++, role: 'user', content: text };
    const botId = this.nextId++;
    const botMsg: ChatMessage = { id: botId, role: 'assistant', content: '' };

    this.messages.update((list) => [...list, userMsg, botMsg]);
    this.inputText.set('');
    this.streaming.set(true);

    // Tự nhận diện productId nếu khách đang xem trang /shop/:id
    const match = /^\/shop\/(\d+)/.exec(this.router.url);
    const productId = match ? Number(match[1]) : null;

    this.abortController = new AbortController();
    let fullText = '';

    try {
      const response = await fetch(`${API_CONFIG.baseUrl}/chatbot/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, productId, history }),
        signal: this.abortController.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error('Chatbot stream unavailable');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        fullText += chunk;
        this.updateBotMessage(botId, fullText);
      }

      fullText += decoder.decode();
      this.updateBotMessage(botId, fullText);
      this.attachProductCards(botId, fullText);
    } catch (err: unknown) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        this.updateBotMessage(
          botId,
          fullText || 'Xin lỗi, trợ lý AI hiện đang tạm gián đoạn. Bạn có thể tìm sản phẩm trực tiếp trên thanh tìm kiếm nhé!',
        );
      }
    } finally {
      this.streaming.set(false);
      this.abortController = null;
    }
  }

  private updateBotMessage(id: number, content: string): void {
    this.messages.update((list) => list.map((m) => (m.id === id ? { ...m, content } : m)));
  }

  private attachProductCards(msgId: number, content: string): void {
    const ids = Array.from(new Set(Array.from(content.matchAll(/\/shop\/(\d+)/g), (m) => Number(m[1])))).slice(0, 4);
    for (const pid of ids) {
      this.http
        .get<ChatProductCard>(`${API_CONFIG.baseUrl}/chatbot/products/${pid}`)
        .pipe(catchError(() => of(null)))
        .subscribe((card) => {
          if (!card) return;
          this.messages.update((list) =>
            list.map((m) =>
              m.id === msgId ? { ...m, products: [...(m.products ?? []), card] } : m,
            ),
          );
        });
    }
  }

  ngOnDestroy(): void {
    this.abortController?.abort();
  }
}
