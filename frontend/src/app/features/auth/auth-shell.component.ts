import {
  Component,
  ViewEncapsulation,
  afterNextRender,
  computed,
  input,
  signal,
  OnDestroy,
} from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-auth-shell',
  imports: [RouterLink],
  host: { class: 'auth-body' },
  templateUrl: './auth-shell.component.html',
  styleUrl: './auth-shell.component.scss',
  encapsulation: ViewEncapsulation.None,
})
export class AuthShellComponent {
  readonly registration = input(false);
  readonly recovery = input(false);
}

@Component({
  selector: 'app-lookbook',
  host: { class: 'col-lg-6 d-none d-lg-flex auth-editorial-col' },
  templateUrl: './lookbook.component.html',
})
export class LookbookComponent implements OnDestroy {
  readonly registration = input(false);
  readonly slide = signal(0);
  readonly images = computed(() =>
    this.registration()
      ? [
          'https://res.cloudinary.com/dxk6xlsre/image/upload/v1792256284/register1.jpg',
          'https://res.cloudinary.com/dxk6xlsre/image/upload/v1792687354/register2.png',
          'https://res.cloudinary.com/dxk6xlsre/image/upload/v1792686176/register3.png',
        ]
      : [
          'https://res.cloudinary.com/dxk6xlsre/image/upload/v1792256020/login1.jpg',
          'https://res.cloudinary.com/dxk6xlsre/image/upload/f_auto,q_auto,w_1200/v1792252478/login2.png',
          'https://res.cloudinary.com/dxk6xlsre/image/upload/v1792254398/login3.png',
        ],
  );
  private timer?: ReturnType<typeof setInterval>;
  constructor() {
    afterNextRender(() => this.select(0));
  }
  select(index: number) {
    this.slide.set(index);
    clearInterval(this.timer);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.timer = setInterval(
        () => this.slide.update((i) => (i + 1) % this.images().length),
        5000,
      );
    }
  }
  ngOnDestroy() {
    clearInterval(this.timer);
  }
}
