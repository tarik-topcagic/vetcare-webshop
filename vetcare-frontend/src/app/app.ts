import { DOCUMENT } from '@angular/common';
import { Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Meta } from '@angular/platform-browser';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';

const NOINDEX_PATH = /^\/(korpa|narudzba)(?=[/?#]|$)/;

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly router = inject(Router);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);
  private readonly siteSchema = this.document.head.querySelector('script[type="application/ld+json"]');

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        const privatePage = NOINDEX_PATH.test(event.urlAfterRedirects);
        let route = this.router.routerState.snapshot.root;
        while (route.firstChild) route = route.firstChild;
        if (event.urlAfterRedirects.startsWith('/admin') || privatePage || route.data['noindex'] === true) {
          this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
        } else {
          this.meta.removeTag("name='robots'");
        }
        if (privatePage) {
          this.siteSchema?.remove();
        } else if (this.siteSchema && !this.siteSchema.isConnected) {
          this.document.head.appendChild(this.siteSchema);
        }
      });
  }
}
