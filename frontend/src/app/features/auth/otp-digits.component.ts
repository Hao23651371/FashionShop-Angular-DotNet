import {
  AfterViewInit,
  Component,
  Directive,
  ElementRef,
  inject,
  input,
  model,
  viewChildren,
} from '@angular/core';

@Directive({ selector: 'dialog[appOtpDialog]' })
export class OtpDialogDirective implements AfterViewInit {
  private readonly dialog = inject<ElementRef<HTMLDialogElement>>(ElementRef).nativeElement;
  ngAfterViewInit() {
    this.dialog.showModal();
    this.dialog.querySelector('input')?.focus();
  }
}

@Component({
  selector: 'app-otp-digits',
  template: `
    @for (i of indices; track i) {
      <input
        #digit
        type="text"
        inputmode="numeric"
        [attr.autocomplete]="i === 0 ? 'one-time-code' : 'off'"
        [attr.aria-label]="'Chữ số OTP thứ ' + (i + 1)"
        [class]="recovery() ? 'otp-box-input' : 'otp-digit'"
        [class.is-invalid]="invalid()"
        [value]="code()[i]?.trim() || ''"
        (focus)="digit.select()"
        (click)="digit.select()"
        (keydown)="key($event, i)"
        (input)="update(i, digit.value)"
        (paste)="paste($event, i)"
      />
    }
  `,
  styleUrl: './otp-digits.component.css',
})
export class OtpDigitsComponent {
  readonly indices = [0, 1, 2, 3, 4, 5];
  readonly recovery = input(false);
  readonly invalid = input(false);
  readonly code = model('');
  private readonly digits = viewChildren<ElementRef<HTMLInputElement>>('digit');
  private focus(i: number) {
    const el = this.digits()[i]?.nativeElement;
    el?.focus();
    el?.select();
  }
  update(i: number, value: string) {
    const fields = this.digits().map((d) => d.nativeElement);
    const numbers = value.replace(/\D/g, '').slice(0, 6);
    const start = numbers.length === 6 ? 0 : i;
    fields[i].value = '';
    for (let j = 0; j < numbers.length && start + j < 6; j++) fields[start + j].value = numbers[j];
    const next = fields
      .map((el) => el.value || ' ')
      .join('')
      .trimEnd();
    this.code.set(next);
    this.focus(Math.min(5, start + numbers.length));
  }
  paste(e: ClipboardEvent, i: number) {
    e.preventDefault();
    const text = e.clipboardData?.getData('text') || '';
    if (/\d/.test(text)) this.update(i, text);
  }
  key(e: KeyboardEvent, i: number) {
    if (e.key === 'Backspace' && i > 0 && !this.code()[i]?.trim()) {
      e.preventDefault();
      this.update(i - 1, '');
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      this.focus(i + (e.key === 'ArrowLeft' ? -1 : 1));
    }
  }
}
