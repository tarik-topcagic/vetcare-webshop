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

let observerConfirmedWorking = false;
let canarySetUp = false;

function ensureObserverCanary(): void {
  if (canarySetUp || typeof IntersectionObserver === 'undefined') {
    return;
  }
  canarySetUp = true;
  try {
    const canaryObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          observerConfirmedWorking = true;
          canaryObserver.disconnect();
        }
      }
    }, { threshold: 0 });
    canaryObserver.observe(document.documentElement);
  } catch {
    // leave observerConfirmedWorking false so the last-resort fallbacks stay armed
  }
}

function parseRootMarginPx(rootMargin: string): { top: number; right: number; bottom: number; left: number } {
  const values = rootMargin.trim().split(/\s+/).map((v) => parseFloat(v) || 0);
  const top = values[0] ?? 0;
  const right = values[1] ?? top;
  const bottom = values[2] ?? top;
  const left = values[3] ?? right;
  return { top, right, bottom, left };
}

function isRectIntersecting(rect: DOMRect, rootMargin: string, threshold: number): boolean {
  if (rect.width <= 0 || rect.height <= 0) {
    return false;
  }
  const margin = parseRootMarginPx(rootMargin);
  const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
  const rootLeft = -margin.left;
  const rootTop = -margin.top;
  const rootRight = viewportWidth + margin.right;
  const rootBottom = viewportHeight + margin.bottom;

  const overlapWidth = Math.min(rect.right, rootRight) - Math.max(rect.left, rootLeft);
  const overlapHeight = Math.min(rect.bottom, rootBottom) - Math.max(rect.top, rootTop);
  if (overlapWidth <= 0 || overlapHeight <= 0) {
    return false;
  }
  const targetArea = rect.width * rect.height;
  return (overlapWidth * overlapHeight) / targetArea >= threshold;
}

interface PendingEntry {
  el: HTMLElement;
  threshold: number;
  rootMargin: string;
  onVisible: () => void;
}

const pendingEntries = new Set<PendingEntry>();

const POLL_INTERVAL_MS = 400;
const LAST_RESORT_DELAY_MS = 15000;

let pollHandle: ReturnType<typeof setInterval> | null = null;

function checkPendingEntries(): void {
  if (pendingEntries.size === 0) {
    return;
  }
  const toReveal: PendingEntry[] = [];
  for (const entry of pendingEntries) {
    const rect = entry.el.getBoundingClientRect();
    if (isRectIntersecting(rect, entry.rootMargin, entry.threshold)) {
      toReveal.push(entry);
    }
  }
  for (const entry of toReveal) {
    entry.onVisible();
  }
}

function ensurePolling(): void {
  if (pollHandle != null) {
    return;
  }
  pollHandle = setInterval(() => {
    if (pendingEntries.size === 0) {
      clearInterval(pollHandle!);
      pollHandle = null;
      return;
    }
    checkPendingEntries();
  }, POLL_INTERVAL_MS);
}

let globalFallbacksStarted = false;

function ensureGlobalFallbacks(): void {
  if (globalFallbacksStarted) {
    return;
  }
  globalFallbacksStarted = true;

  ensureObserverCanary();

  window.addEventListener('resize', () => checkPendingEntries(), { passive: true });

  window.addEventListener(
    'scroll',
    function onFirstScroll() {
      window.removeEventListener('scroll', onFirstScroll);
      if (!observerConfirmedWorking) {
        checkPendingEntries();
      }
    },
    { passive: true, once: true }
  );

  setTimeout(() => {
    if (!observerConfirmedWorking) {
      for (const entry of [...pendingEntries]) {
        entry.onVisible();
      }
    }
  }, LAST_RESORT_DELAY_MS);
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
  private pendingEntry: PendingEntry | null = null;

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
      return;
    }

    this.pendingEntry = {
      el: this.el,
      threshold: this.threshold,
      rootMargin: this.rootMargin,
      onVisible: () => this.reveal(),
    };
    pendingEntries.add(this.pendingEntry);
    ensurePolling();
    ensureGlobalFallbacks();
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
    if (this.pendingEntry != null) {
      pendingEntries.delete(this.pendingEntry);
      this.pendingEntry = null;
    }
    if (!this.observed) {
      return;
    }
    const { observer, callbacks } = getSharedObserver(this.threshold, this.rootMargin);
    observer.unobserve(this.el);
    callbacks.delete(this.el);
    this.observed = false;
  }
}
