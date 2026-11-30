import { Directive, ElementRef, HostListener, Input, OnChanges, OnDestroy, Renderer2, inject } from '@angular/core';

interface SharedObserverEntry {
  observer: IntersectionObserver;
  callbacks: Map<Element, () => void>;
}

const sharedObservers = new Map<string, SharedObserverEntry>();

function getSharedObserver(threshold: number, rootMargin: string): SharedObserverEntry {
  const key = `${threshold}|${rootMargin}`;
  let entry = sharedObservers.get(key);
  if (!entry) {
    const callbacks = new Map<Element, () => void>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const observerEntry of entries) {
          if (observerEntry.isIntersecting) {
            callbacks.get(observerEntry.target)?.();
          }
        }
      },
      { threshold, rootMargin }
    );
    entry = { observer, callbacks };
    sharedObservers.set(key, entry);
  }
  return entry;
}

@Directive({
  selector: '[appRevealOnScroll]',
  standalone: true,
})
export class RevealOnScrollDirective implements OnChanges, OnDestroy {
  @Input('appRevealOnScroll') enabled = true;
  @Input() threshold = 0.15;
  @Input() rootMargin = '0px 0px -40px 0px';

  private readonly el = inject(ElementRef<HTMLElement>).nativeElement;
  private readonly renderer = inject(Renderer2);

  private observed = false;
  private revealed = false;

  @HostListener('focusin')
  protected onFocusIn(): void {
    this.reveal();
  }

  ngOnChanges(): void {
    if (this.enabled) {
      this.activate();
    } else {
      this.deactivate();
    }
  }

  ngOnDestroy(): void {
    this.disconnect();
  }

  private activate(): void {
    if (this.revealed || this.observed) {
      return;
    }
    this.renderer.addClass(this.el, 'reveal');

    if (typeof IntersectionObserver === 'undefined') {
      this.reveal();
      return;
    }

    try {
      const { observer, callbacks } = getSharedObserver(this.threshold, this.rootMargin);
      callbacks.set(this.el, () => this.reveal());
      observer.observe(this.el);
      this.observed = true;
    } catch {
      this.reveal();
    }
  }

  private deactivate(): void {
    this.disconnect();
    if (!this.revealed) {
      this.renderer.removeClass(this.el, 'reveal');
    }
  }

  private reveal(): void {
    if (this.revealed) {
      return;
    }
    this.revealed = true;
    this.renderer.addClass(this.el, 'revealed');
    this.disconnect();
  }

  private disconnect(): void {
    if (!this.observed) {
      return;
    }
    const { observer, callbacks } = getSharedObserver(this.threshold, this.rootMargin);
    observer.unobserve(this.el);
    callbacks.delete(this.el);
    this.observed = false;
  }
}
