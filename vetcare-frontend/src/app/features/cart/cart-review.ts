import { Injectable, OnDestroy, computed, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { CartService } from '../../core/services/cart.service';
import { CartApi, CartLineCheck, checkLines, patchesFrom } from './cart-api';
import { CartLineView } from './cart-line/cart-line';

@Injectable()
export class CartReview implements OnDestroy {
  private readonly cart = inject(CartService);
  private readonly api = inject(CartApi);

  private readonly checks = signal<ReadonlyMap<number, CartLineCheck>>(new Map());
  private readonly priceChanges = signal<ReadonlyMap<number, number>>(new Map());
  private subscription: Subscription | null = null;

  readonly checkFailed = signal(false);
  readonly loading = signal(false);

  readonly lines = computed<CartLineView[]>(() => {
    const checks = this.checks();
    const changes = this.priceChanges();
    return this.cart.items().map((item) => {
      const state = checks.get(item.productId)?.state ?? 'ok';
      const blocked = state !== 'ok';
      return {
        item,
        state,
        previousPrice: changes.get(item.productId) ?? null,
        blocked,
        lineTotal: blocked ? 0 : item.price * item.quantity,
      };
    });
  });

  readonly blockedCount = computed(() => this.lines().filter((l) => l.blocked).length);
  readonly orderableCount = computed(() =>
    this.lines().reduce((sum, l) => (l.blocked ? sum : sum + l.item.quantity), 0),
  );
  readonly total = computed(() => this.lines().reduce((sum, l) => sum + l.lineTotal, 0));
  readonly canContinue = computed(() => this.lines().length > 0 && this.blockedCount() === 0);
  readonly hasPrescription = computed(() => this.lines().some((l) => !l.blocked && l.item.requiresPrescription === true));

  refresh(): void {
    this.subscription?.unsubscribe();
    this.subscription = null;
    const items = this.cart.items();
    if (items.length === 0) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.subscription = this.api.lookup(items.map((i) => i.productId)).subscribe({
      next: (products) => {
        const results = checkLines(this.cart.items(), products);
        const changes = new Map(this.priceChanges());
        for (const r of results) {
          if (r.previousPrice != null) changes.set(r.productId, r.previousPrice);
        }
        this.priceChanges.set(changes);
        this.checks.set(new Map(results.map((r) => [r.productId, r])));
        this.cart.update(patchesFrom(results));
        this.checkFailed.set(false);
        this.loading.set(false);
      },
      error: () => {
        this.checkFailed.set(true);
        this.loading.set(false);
      },
    });
  }

  setQuantity(productId: number, quantity: number): void {
    this.cart.setQuantity(productId, quantity);
  }

  remove(productId: number): void {
    this.cart.remove(productId);
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }
}
