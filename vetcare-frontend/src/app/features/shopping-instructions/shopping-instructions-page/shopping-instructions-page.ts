import { Component, DestroyRef, ElementRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Meta } from '@angular/platform-browser';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationSkipped, Router, RouterLink } from '@angular/router';
import { filter, take } from 'rxjs';
import { ShoppingStepsComponent } from '../shopping-steps/shopping-steps';
import { CONTACT_PHONE_DISPLAY, CONTACT_PHONE_HREF } from '../../../shared/data/contact';

const META_DESCRIPTION = 'Kako naručiti, dostava i plaćanje u Vetcare veterinarskoj apoteci.';

const SECTIONS = [
  { id: 'kako-naruciti', label: 'Kako naručiti' },
  { id: 'dostava', label: 'Preuzimanje i dostava' },
  { id: 'placanje', label: 'Način plaćanja' },
  { id: 'faq', label: 'Česta pitanja' },
];

@Component({
  selector: 'app-shopping-instructions-page',
  imports: [RouterLink, ShoppingStepsComponent],
  templateUrl: './shopping-instructions-page.html',
  styleUrl: './shopping-instructions-page.scss',
})
export class ShoppingInstructionsPageComponent {
  protected readonly sections = SECTIONS;
  protected readonly phoneDisplay = CONTACT_PHONE_DISPLAY;
  protected readonly phoneHref = CONTACT_PHONE_HREF;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly router = inject(Router);

  constructor() {
    const meta = inject(Meta);
    const previous = meta.getTag("name='description'")?.content ?? null;
    meta.updateTag({ name: 'description', content: META_DESCRIPTION });
    inject(DestroyRef).onDestroy(() => {
      if (previous !== null) {
        meta.updateTag({ name: 'description', content: previous });
      } else {
        meta.removeTag("name='description'");
      }
    });

    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd || event instanceof NavigationSkipped),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        const tree = this.router.parseUrl(event instanceof NavigationEnd ? event.urlAfterRedirects : event.url);
        const segments = tree.root.children['primary']?.segments ?? [];
        if (segments.length === 1 && segments[0].path === 'kupovina') {
          requestAnimationFrame(() => this.reveal(tree.fragment));
        }
      });
  }

  protected openContact(event: MouseEvent): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd || event instanceof NavigationCancel || event instanceof NavigationError),
        take(1),
      )
      .subscribe((event) => {
        if (event instanceof NavigationEnd) {
          window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        }
      });
  }

  private reveal(fragment: string | null): void {
    const target = fragment ? this.host.nativeElement.querySelector<HTMLElement>(`[id="${CSS.escape(fragment)}"]`) : null;
    if (!target) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      return;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const go = () => {
      target.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth', block: 'start' });
      target.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    };
    if (document.fonts.status === 'loaded') {
      go();
    } else {
      document.fonts.ready.then(go);
    }
  }
}
