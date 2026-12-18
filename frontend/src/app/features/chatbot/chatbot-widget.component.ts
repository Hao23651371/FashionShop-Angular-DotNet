import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import {
  Component,
  ElementRef,
  OnDestroy,
  PLATFORM_ID,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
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

const DEFAULT_WELCOME =
  '👋 Xin chào bạn! Mình là trợ lý FashionShop ✨\n\n' +
  'Mình có thể hỗ trợ bạn:\n' +
  '• 🎟️ Tra cứu Mã giảm giá & Ưu đãi hôm nay\n' +
  '• 💰 Lọc sản phẩm theo giá (ví dụ: "dưới 500k", "từ 300k đến 700k")\n' +
  '• 👗 Xem sản phẩm đang Sale theo loại (ví dụ: "Đầm nào đang giảm giá?")\n' +
  '• 📦 Kiểm tra Size, Màu sắc & Tồn kho còn hàng\n\n' +
  'Bạn đang cần tìm sản phẩm thời trang nào để mình tư vấn ngay nhé! 🥰';

const QUICK_CHIPS: { label: string; query: string }[] = [
  { label: '👗 Đầm giảm giá', query: 'Đầm nào đang giảm giá?' },
  { label: '💰 Đồ dưới 500k', query: 'Đồ dưới 500k' },
  { label: '🎟️ Mã giảm giá', query: 'Có mã giảm giá không?' },
  { label: '📦 Kiểm tra tồn kho & Size', query: 'Kiểm tra tồn kho và size' },
  { label: '👔 Áo sơ mi nam', query: 'Áo sơ mi nam' },
  { label: '🔥 Hot Sale hôm nay', query: 'Có gì đang giảm giá?' },
  { label: '🚚 Phí ship & Đổi trả', query: 'Chính sách đổi trả và phí ship' },
];

@Component({
  selector: 'app-chatbot-widget',
  standalone: true,
  imports: [FormsModule, RouterLink],
  styles: [
    `
      .chat-toggle {
        position: fixed;
        right: 24px;
        bottom: 24px;
        z-index: 1050;
        width: 62px;
        height: 62px;
        border-radius: 50%;
        border: 0;
        background: linear-gradient(135deg, #181d27 0%, #2b3342 100%);
        color: #ffffff;
        font-size: 1.55rem;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 10px 25px rgba(24, 29, 39, 0.4), 0 0 0 1px rgba(255, 255, 255, 0.15) inset;
        transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
        cursor: pointer;
      }
      .chat-toggle:hover {
        transform: scale(1.08) translateY(-2px);
        box-shadow: 0 14px 30px rgba(24, 29, 39, 0.48);
      }
      .chat-badge-pulse {
        position: absolute;
        top: 2px;
        right: 2px;
        width: 14px;
        height: 14px;
        border-radius: 50%;
        background: #10b981;
        border: 2.5px solid #ffffff;
        animation: pulse-ring 2s infinite;
      }
      @keyframes pulse-ring {
        0% {
          box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.7);
        }
        70% {
          box-shadow: 0 0 0 7px rgba(16, 185, 129, 0);
        }
        100% {
          box-shadow: 0 0 0 0 rgba(16, 185, 129, 0);
        }
      }

      .chat-box {
        position: fixed;
        right: 24px;
        bottom: 98px;
        z-index: 1050;
        width: 480px;
        max-width: calc(100vw - 32px);
        height: 680px;
        max-height: calc(100vh - 110px);
        display: flex;
        flex-direction: column;
        background: #ffffff;
        border-radius: 22px;
        overflow: hidden;
        box-shadow: 0 20px 60px rgba(15, 23, 42, 0.22), 0 0 1px rgba(0, 0, 0, 0.1);
        border: 1px solid rgba(226, 232, 240, 0.8);
        font-size: 0.94rem;
        animation: chat-pop 0.3s cubic-bezier(0.16, 1, 0.3, 1);
      }
      @keyframes chat-pop {
        from {
          opacity: 0;
          transform: translateY(20px) scale(0.96);
        }
        to {
          opacity: 1;
          transform: translateY(0) scale(1);
        }
      }

      .chat-header {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 14px 18px;
        color: #ffffff;
        background: linear-gradient(135deg, #181d27 0%, #2b3342 100%);
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      }
      .chat-avatar-wrapper {
        position: relative;
        flex-shrink: 0;
      }
      .chat-avatar {
        width: 42px;
        height: 42px;
        border-radius: 50%;
        background: linear-gradient(135deg, #facc15 0%, #f59e0b 100%);
        color: #181d27;
        font-size: 1.3rem;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 2px 8px rgba(245, 158, 11, 0.4);
      }
      .chat-status-dot {
        position: absolute;
        bottom: 0;
        right: 0;
        width: 11px;
        height: 11px;
        border-radius: 50%;
        background: #10b981;
        border: 2px solid #181d27;
      }
      .chat-title-group {
        flex: 1;
        min-width: 0;
      }
      .chat-title {
        font-weight: 700;
        font-size: 1.02rem;
        line-height: 1.25;
      }
      .chat-status {
        font-size: 0.78rem;
        color: #cbd5e1;
        display: flex;
        align-items: center;
        gap: 5px;
        margin-top: 2px;
      }
      .chat-head-btn {
        border: 0;
        background: transparent;
        color: #cbd5e1;
        font-size: 1.1rem;
        width: 34px;
        height: 34px;
        border-radius: 8px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: all 0.2s;
        cursor: pointer;
      }
      .chat-head-btn:hover {
        color: #ffffff;
        background: rgba(255, 255, 255, 0.12);
      }

      .chat-msgs {
        flex: 1;
        overflow-y: auto;
        padding: 18px 16px;
        background: #f8fafc;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .chat-row {
        display: flex;
        align-items: flex-end;
        gap: 8px;
      }
      .chat-row.user {
        justify-content: flex-end;
      }
      .mini-avatar {
        width: 30px;
        height: 30px;
        border-radius: 50%;
        flex-shrink: 0;
        font-size: 0.9rem;
        display: flex;
        align-items: center;
        justify-content: center;
        margin-bottom: 2px;
      }
      .mini-avatar.bot {
        background: linear-gradient(135deg, #facc15, #f59e0b);
        color: #1e293b;
        box-shadow: 0 2px 5px rgba(245, 158, 11, 0.3);
      }
      .chat-msg {
        padding: 12px 16px;
        border-radius: 18px;
        max-width: 82%;
        line-height: 1.55;
        white-space: pre-wrap;
        word-wrap: break-word;
        font-size: 0.92rem;
      }
      .chat-msg.user {
        background: linear-gradient(135deg, #1e293b 0%, #334155 100%);
        color: #ffffff;
        border-bottom-right-radius: 4px;
        box-shadow: 0 4px 12px rgba(30, 41, 59, 0.15);
      }
      .chat-msg.bot {
        background: #ffffff;
        color: #1e293b;
        border: 1px solid #e2e8f0;
        border-bottom-left-radius: 4px;
        box-shadow: 0 3px 10px rgba(0, 0, 0, 0.04);
      }

      .chat-product-card {
        display: flex;
        flex-direction: column;
        gap: 8px;
        background: #ffffff;
        border: 1.5px solid #e2e8f0;
        border-radius: 14px;
        padding: 10px 12px;
        margin-top: 8px;
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.05);
      }
      .chat-product-card-top {
        display: flex;
        gap: 12px;
        align-items: flex-start;
      }
      .chat-product-card-img-wrap {
        width: 72px;
        height: 92px;
        border-radius: 10px;
        overflow: hidden;
        flex-shrink: 0;
        background: #f1f5f9;
      }
      .chat-product-card-img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      .chat-product-card-title {
        font-weight: 700;
        font-size: 0.9rem;
        color: #0f172a;
        text-decoration: none;
        display: block;
        margin-bottom: 3px;
      }
      .chat-product-card-meta {
        font-size: 0.76rem;
        color: #64748b;
        margin-bottom: 4px;
      }
      .chat-product-card-price-now {
        color: #ef4444;
        font-weight: 700;
        font-size: 0.94rem;
      }
      .chat-product-card-price-old {
        color: #94a3b8;
        text-decoration: line-through;
        font-size: 0.78rem;
      }
      .chat-product-card-badge {
        background: #fee2e2;
        color: #ef4444;
        font-size: 0.7rem;
        font-weight: 700;
        padding: 2px 6px;
        border-radius: 4px;
      }
      .chat-product-card-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        width: 100%;
        padding: 7px 12px;
        border-radius: 8px;
        font-size: 0.8rem;
        font-weight: 600;
        text-decoration: none;
      }
      .chat-product-card-btn-detail {
        background: #f1f5f9;
        color: #334155;
        border: 1px solid #cbd5e1;
      }
      .chat-product-card-btn-checkout {
        background: #0f172a;
        color: #ffffff;
        border: 1px solid #0f172a;
      }

      .typing {
        display: inline-flex;
        gap: 5px;
        align-items: center;
        padding: 4px 2px;
      }
      .typing span {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #94a3b8;
        animation: chat-bounce 1.3s infinite ease-in-out;
      }
      .typing span:nth-child(2) {
        animation-delay: 0.18s;
      }
      .typing span:nth-child(3) {
        animation-delay: 0.36s;
      }
      @keyframes chat-bounce {
        0%,
        60%,
        100% {
          transform: translateY(0);
          opacity: 0.4;
        }
        30% {
          transform: translateY(-6px);
          opacity: 1;
        }
      }

      .chat-chips-container {
        background: #f8fafc;
        border-top: 1px solid #e2e8f0;
        padding: 8px 12px 6px;
      }
      .chat-chips-label {
        font-size: 0.76rem;
        color: #64748b;
        font-weight: 600;
        margin-bottom: 6px;
        padding-left: 4px;
        display: flex;
        align-items: center;
        gap: 4px;
      }
      .chat-chips {
        display: flex;
        gap: 8px;
        overflow-x: auto;
        scrollbar-width: none;
        white-space: nowrap;
        padding-bottom: 4px;
      }
      .chat-chips::-webkit-scrollbar {
        display: none;
      }
      .chat-chips button {
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #1e293b;
        border-radius: 999px;
        padding: 6px 14px;
        font-size: 0.82rem;
        font-weight: 500;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
        transition: all 0.2s ease;
        cursor: pointer;
      }
      .chat-chips button:hover:not(:disabled) {
        background: #0f172a;
        color: #ffffff;
        border-color: #0f172a;
        transform: translateY(-1px);
      }

      .chat-input-bar {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 12px 16px;
        background: #ffffff;
        border-top: 1px solid #f1f5f9;
      }
      .chat-input {
        flex: 1;
        border: 1.5px solid #e2e8f0;
        border-radius: 999px;
        padding: 10px 16px;
        font-size: 0.92rem;
        outline: none;
        background: #f8fafc;
      }
      .chat-input:focus {
        border-color: #0f172a;
        background: #ffffff;
      }
      .chat-send {
        width: 44px;
        height: 44px;
        border-radius: 50%;
        border: 0;
        flex-shrink: 0;
        background: linear-gradient(135deg, #181d27 0%, #2b3342 100%);
        color: #ffffff;
        font-size: 1.05rem;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .chat-send:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }

      @media (max-width: 576px) {
        .chat-box {
          right: 8px;
          left: 8px;
          bottom: 84px;
          width: auto;
          max-width: none;
          height: calc(100vh - 100px);
          border-radius: 18px;
        }
        .chat-toggle {
          right: 16px;
          bottom: 16px;
          width: 56px;
          height: 56px;
          font-size: 1.4rem;
        }
      }
    `,
  ],
  template: `
    <!-- Nút mở chat tròn nổi -->
    <button
      type="button"
      class="chat-toggle"
      aria-label="Mở chat với trợ lý FashionShop"
      title="Trò chuyện cùng trợ lý FashionShop ✨"
      (click)="toggleOpen()"
    >
      <i class="bi" [class.bi-chat-heart-fill]="!open()" [class.bi-x-lg]="open()"></i>
      <span class="chat-badge-pulse"></span>
    </button>

    <!-- Khung Chatbox giống 1:1 chatbox.html -->
    @if (open()) {
      <div class="chat-box" role="dialog" aria-label="Trợ lý FashionShop">
        <div class="chat-header">
          <div class="chat-avatar-wrapper">
            <div class="chat-avatar"><i class="bi bi-stars"></i></div>
            <div class="chat-status-dot"></div>
          </div>
          <div class="chat-title-group">
            <div class="chat-title">Trợ lý FashionShop ✨</div>
            <div class="chat-status">
              <i class="bi bi-circle-fill" style="font-size: 0.45rem; color: #10b981"></i>
              Trực tuyến • Tư vấn 24/7
            </div>
          </div>
          <div class="d-flex align-items-center gap-1">
            <button
              type="button"
              class="chat-head-btn"
              aria-label="Làm mới hội thoại"
              title="Xóa lịch sử & Bắt đầu lại"
              (click)="resetChat()"
            >
              <i class="bi bi-arrow-clockwise"></i>
            </button>
            <button
              type="button"
              class="chat-head-btn"
              aria-label="Đóng chat"
              title="Thu nhỏ"
              (click)="close()"
            >
              <i class="bi bi-x-lg"></i>
            </button>
          </div>
        </div>

        <!-- Danh sách tin nhắn -->
        <div class="chat-msgs" #msgsEl>
          @for (msg of messages(); track msg.id) {
            <div class="chat-row" [class.user]="msg.role === 'user'" [class.bot]="msg.role === 'assistant'">
              @if (msg.role === 'assistant') {
                <div class="mini-avatar bot"><i class="bi bi-stars"></i></div>
              }
              <div class="chat-msg" [class.user]="msg.role === 'user'" [class.bot]="msg.role === 'assistant'">
                @if (!msg.content && streaming() && msg.role === 'assistant') {
                  <span class="typing"><span></span><span></span><span></span></span>
                } @else {
                  {{ msg.content }}
                }

                @if (msg.products && msg.products.length > 0) {
                  @for (p of msg.products; track p.id) {
                    <div class="chat-product-card">
                      <div class="chat-product-card-top">
                        <a [routerLink]="['/shop', p.id]" class="chat-product-card-img-wrap">
                          <img [src]="p.imageUrl || '/images/logo.png'" [alt]="p.name" class="chat-product-card-img" />
                        </a>
                        <div class="flex-grow-1 min-w-0">
                          <a [routerLink]="['/shop', p.id]" class="chat-product-card-title">{{ p.name }}</a>
                          <div class="chat-product-card-meta">
                            {{ p.categoryName }} • {{ p.totalStock > 0 ? 'Còn ' + p.totalStock + ' sp' : 'Tạm hết hàng' }}
                          </div>
                          <div class="d-flex align-items-baseline gap-2 flex-wrap">
                            <span class="chat-product-card-price-now">{{ p.currentPriceFormatted }}</span>
                            @if (p.onSale && p.priceFormatted) {
                              <span class="chat-product-card-price-old">{{ p.priceFormatted }}</span>
                              <span class="chat-product-card-badge">-{{ p.discountPercent }}%</span>
                            }
                          </div>
                        </div>
                      </div>
                      <div class="d-flex flex-column gap-1">
                        <a [routerLink]="['/shop', p.id]" class="chat-product-card-btn chat-product-card-btn-detail">
                          <i class="bi bi-eye"></i><span>Chi tiết</span>
                        </a>
                        @if (p.totalStock > 0) {
                        <a
                          [routerLink]="['/checkout']"
                          [queryParams]="{ productId: p.id }"
                          class="chat-product-card-btn chat-product-card-btn-checkout"
                        >
                          <i class="bi bi-credit-card-2-front-fill"></i><span>Tiến hành thanh toán</span>
                        </a>
                        }
                      </div>
                    </div>
                  }
                }
              </div>
            </div>
          }
        </div>

        <!-- 7 Câu hỏi gợi ý nhanh (Chips scroll ngang giống 1:1 chatbox.html) -->
        <div class="chat-chips-container">
          <div class="chat-chips-label">
            <i class="bi bi-lightbulb-fill text-warning"></i> Câu hỏi thường gặp:
          </div>
          <div class="chat-chips">
            @for (chip of quickChips; track chip.query) {
              <button type="button" [disabled]="streaming()" (click)="sendQuick(chip.query)">
                {{ chip.label }}
              </button>
            }
          </div>
        </div>

        <!-- Thanh nhập tin nhắn -->
        <form class="chat-input-bar" (ngSubmit)="send()">
          <input
            type="text"
            name="chatInput"
            class="chat-input"
            maxlength="500"
            [ngModel]="inputText()"
            (ngModelChange)="inputText.set($event)"
            placeholder="Hỏi về sản phẩm, size, giá, voucher..."
            autocomplete="off"
            [disabled]="streaming()"
          />
          <button type="submit" class="chat-send" [disabled]="streaming() || !inputText().trim()" aria-label="Gửi tin nhắn">
            <i class="bi bi-send-fill"></i>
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

  @ViewChild('msgsEl') msgsEl?: ElementRef<HTMLDivElement>;

  readonly quickChips = QUICK_CHIPS;
  readonly open = signal(false);
  readonly inputText = signal('');
  readonly streaming = signal(false);
  readonly messages = signal<ChatMessage[]>([{ id: 1, role: 'assistant', content: DEFAULT_WELCOME }]);

  private nextId = 2;
  private abortController: AbortController | null = null;

  toggleOpen(): void {
    if (this.open()) this.close();
    else {
      this.open.set(true);
      this.scrollToBottom();
    }
  }

  close(): void {
    this.abortController?.abort();
    this.abortController = null;
    this.streaming.set(false);
    this.open.set(false);
  }

  resetChat(): void {
    this.abortController?.abort();
    this.abortController = null;
    this.streaming.set(false);
    this.messages.set([{ id: this.nextId++, role: 'assistant', content: DEFAULT_WELCOME }]);
    this.scrollToBottom();
  }

  sendQuick(query: string): void {
    this.inputText.set(query);
    void this.send();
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
    this.scrollToBottom();

    const match = /^\/shop\/(\d+)/.exec(this.router.url);
    const productId = match ? Number(match[1]) : null;

    const controller = new AbortController();
    this.abortController = controller;
    let fullText = '';

    try {
      const response = await fetch(`${API_CONFIG.baseUrl}/chatbot/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, productId, history }),
        signal: controller.signal,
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
        this.scrollToBottom();
      }

      fullText += decoder.decode();
      this.updateBotMessage(botId, fullText);
      // Backend trả ID khớp với bộ lọc, không phân tích đường dẫn do AI tạo.
      this.attachProductCards(botId, response.headers.get('X-Product-Ids') ?? '');
      this.scrollToBottom();
    } catch (err: unknown) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        this.updateBotMessage(
          botId,
          fullText || 'Xin lỗi, trợ lý AI hiện đang tạm gián đoạn. Bạn có thể tìm sản phẩm trực tiếp trên thanh tìm kiếm nhé!',
        );
      }
    } finally {
      // Yêu cầu cũ bị hủy không được xóa trạng thái của lượt chat mới.
      if (this.abortController === controller) {
        this.streaming.set(false);
        this.abortController = null;
      }
    }
  }

  private updateBotMessage(id: number, content: string): void {
    this.messages.update((list) => list.map((m) => (m.id === id ? { ...m, content } : m)));
  }

  private attachProductCards(msgId: number, header: string): void {
    const ids = [...new Set(header.split(',').map(Number))]
      .filter(id => Number.isSafeInteger(id) && id > 0).slice(0, 4);
    if (!ids.length) return;
    // Giữ nguyên thứ tự gợi ý ngay cả khi các API chi tiết trả về khác thứ tự.
    forkJoin(ids.map(id => this.http
      .get<ChatProductCard>(`${API_CONFIG.baseUrl}/chatbot/products/${id}`)
      .pipe(catchError(() => of(null)))
    )).subscribe(cards => {
      const products = cards.filter((card): card is ChatProductCard => card !== null);
      this.messages.update(list => list.map(m => m.id === msgId ? { ...m, products } : m));
      this.scrollToBottom();
    });
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      const el = this.msgsEl?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    }, 0);
  }

  ngOnDestroy(): void {
    this.abortController?.abort();
  }
}
