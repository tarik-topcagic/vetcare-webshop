import { Component, ElementRef, OnDestroy, computed, effect, inject, signal, untracked } from '@angular/core';
import { CartDrawerService } from '../../../core/services/cart-drawer.service';
import {
  CartAddEvent,
  CartAddOutcome,
  CartService,
  MAX_CART_LINES,
  MAX_QUANTITY_PER_ITEM,
} from '../../../core/services/cart.service';

const DISPLAY_MS = 4000;
const LEAVE_MS = 200;
const STALE_MS = 2000;
const ANNOUNCE_DELAY_MS = 100;

const TITLES: Record<CartAddOutcome, string> = {
  added: 'Dodano u korpu',
  'max-quantity': `Najviše ${MAX_QUANTITY_PER_ITEM} komada po proizvodu`,
  'cart-full': `Korpa može imati najviše ${MAX_CART_LINES} stavki`,
};

function titleOf(event: CartAddEvent): string {
  const title = TITLES[event.outcome];
  return event.outcome === 'added' && event.quantity > 1 ? `${title} (${event.quantity} kom)` : title;
}

function productLabel(event: CartAddEvent): string {
  const name = event.name.trim();
  const size = event.packageSize?.trim();
  if (!size || name.toLowerCase().includes(size.toLowerCase())) return name;
  return `${name} · ${size}`;
}

@Component({
  selector: 'app-cart-toast',
  templateUrl: './cart-toast.html',
  styleUrl: './cart-toast.scss',
})
export class CartToastComponent implements OnDestroy {
  private readonly cart = inject(CartService);
  private readonly cartDrawer = inject(CartDrawerService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  protected readonly current = signal<CartAddEvent | null>(null);
  protected readonly appeared = signal(false);
  protected readonly leaving = signal(false);
  protected readonly announcement = signal('');

  protected readonly title = computed(() => {
    const event = this.current();
    return event ? titleOf(event) : '';
  });
  protected readonly label = computed(() => {
    const event = this.current();
    return event ? productLabel(event) : '';
  });

  private lastSeq = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private leaveTimer: ReturnType<typeof setTimeout> | null = null;
  private announceTimer: ReturnType<typeof setTimeout> | null = null;
  private remaining = 0;
  private startedAt = 0;
  private hovered = false;
  private focused = false;
  private returnFocus: HTMLElement | null = null;

  constructor() {
    const initial = this.cart.lastAdd();
    if (initial && Date.now() - initial.at > STALE_MS) this.lastSeq = initial.seq;

    effect(() => {
      const event = this.cart.lastAdd();
      if (!event || event.seq <= this.lastSeq) return;
      this.lastSeq = event.seq;
      untracked(() => this.show(event));
    });

    effect(() => {
      if (this.cartDrawer.isOpen()) untracked(() => this.hide());
    });
  }

  ngOnDestroy(): void {
    this.clearTimer();
    this.clearLeaveTimer();
    if (this.announceTimer) clearTimeout(this.announceTimer);
  }

  protected close(): void {
    const active = document.activeElement;
    if (active instanceof HTMLElement && this.host.nativeElement.contains(active)) {
      const target = this.returnFocus;
      if (target?.isConnected) {
        target.focus({ preventScroll: true });
      } else {
        active.blur();
      }
    }
    this.hide();
  }

  protected onAction(): void {
    this.cartDrawer.open();
  }

  protected onPointerEnter(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;
    this.hovered = true;
    this.pause();
  }

  protected onPointerLeave(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;
    this.hovered = false;
    if (!this.focused) this.resume();
  }

  protected onFocusIn(event: FocusEvent): void {
    if (!this.focused) {
      const from = event.relatedTarget;
      this.returnFocus = from instanceof HTMLElement && !this.host.nativeElement.contains(from) ? from : null;
    }
    this.focused = true;
    this.pause();
  }

  protected onFocusOut(event: FocusEvent): void {
    const to = event.relatedTarget;
    if (to instanceof Node && this.host.nativeElement.contains(to)) return;
    this.focused = false;
    if (!this.hovered) this.resume();
  }

  private show(event: CartAddEvent): void {
    this.clearTimer();
    this.clearLeaveTimer();
    const wasVisible = this.current() !== null;
    this.leaving.set(false);
    this.current.set(event);
    if (!wasVisible) {
      this.appeared.set(false);
      requestAnimationFrame(() => requestAnimationFrame(() => this.appeared.set(true)));
    }
    this.announce(`${titleOf(event)}: ${productLabel(event)}`);
    this.remaining = DISPLAY_MS;
    if (!this.hovered && !this.focused) this.startTimer();
  }

  private announce(text: string): void {
    if (this.announceTimer) clearTimeout(this.announceTimer);
    this.announcement.set('');
    this.announceTimer = setTimeout(() => {
      this.announceTimer = null;
      this.announcement.set(text);
    }, ANNOUNCE_DELAY_MS);
  }

  private startTimer(): void {
    if (this.timer || this.remaining <= 0 || !this.current()) return;
    this.startedAt = Date.now();
    this.timer = setTimeout(() => {
      this.timer = null;
      this.hide();
    }, this.remaining);
  }

  private pause(): void {
    if (!this.timer) return;
    this.clearTimer();
    this.remaining -= Date.now() - this.startedAt;
  }

  private resume(): void {
    if (this.leaving()) return;
    this.startTimer();
  }

  private hide(): void {
    if (!this.current() || this.leaving()) return;
    this.clearTimer();
    this.leaving.set(true);
    this.leaveTimer = setTimeout(
      () => {
        this.leaveTimer = null;
        this.current.set(null);
        this.appeared.set(false);
        this.leaving.set(false);
        this.hovered = false;
        this.focused = false;
        this.returnFocus = null;
      },
      this.reducedMotion.matches ? 0 : LEAVE_MS,
    );
  }

  private clearTimer(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private clearLeaveTimer(): void {
    if (this.leaveTimer) {
      clearTimeout(this.leaveTimer);
      this.leaveTimer = null;
    }
  }
}
