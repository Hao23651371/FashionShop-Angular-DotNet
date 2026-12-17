import { Component, inject, afterNextRender } from '@angular/core';
import { RouterLink, ActivatedRoute } from '@angular/router';
@Component({
  selector: 'app-terms',
  imports: [RouterLink],
  templateUrl: './terms.component.html',
  styleUrl: './terms.component.css',
})
export class TermsComponent {
  private route = inject(ActivatedRoute);
  constructor() {
    afterNextRender(() => {
      const route = this.route.snapshot;
      const id =
        route.fragment ||
        ({ policy: 'privacy', support: 'support' } as Record<string, string>)[route.url[0]?.path];
      if (id) document.getElementById(id)?.scrollIntoView();
    });
  }
}
