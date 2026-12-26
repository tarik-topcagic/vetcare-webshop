import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { CartService } from '../../../core/services/cart.service';
import { ToastContainerComponent } from '../../../shared/components/toast/toast-container';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { CartApi, checkLines, patchesFrom } from '../../cart/cart-api';
import { FlowCrumb, FlowShellComponent } from '../../cart/flow-shell/flow-shell';
import { OrderCreated } from '../checkout.model';
import { CheckoutFormComponent, OrderPlaced } from '../checkout-form/checkout-form';
import { OrderSuccessComponent } from '../order-success/order-success';
import { OrderSummaryComponent } from '../order-summary/order-summary';

@Component({
  selector: 'app-checkout-page',
  imports: [ToastContainerComponent, FlowShellComponent, OrderSummaryComponent, CheckoutFormComponent, OrderSuccessComponent],
  templateUrl: './checkout-page.html',
  styleUrl: './checkout-page.scss',
})
export class CheckoutPageComponent {
  private readonly cart = inject(CartService);
  private readonly api = inject(CartApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly crumbs: readonly FlowCrumb[] = [
    { label: 'Početna', link: '/' },
    { label: 'Korpa', link: '/korpa' },
    { label: 'Podaci za narudžbu' },
  ];

  protected readonly lines = this.cart.items;
  protected readonly total = this.cart.subtotal;
  protected readonly result = signal<OrderCreated | null>(null);
  protected readonly confirmationEmail = signal('');

  constructor() {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    if (this.cart.items().length === 0) {
      void this.router.navigate(['/korpa'], { replaceUrl: true });
      return;
    }
    this.verifyCart();
  }

  private verifyCart(): void {
    this.api
      .lookup(this.cart.items().map((i) => i.productId))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (products) => {
          if (this.result()) return;
          const checks = checkLines(this.cart.items(), products);
          if (checks.some((c) => c.state !== 'ok' || c.previousPrice != null)) {
            this.toast.warning('Cijene ili dostupnost nekih proizvoda su se promijenile. Provjerite korpu prije narudžbe.', {
              title: 'Korpa je promijenjena',
              id: 'checkout-cart-changed',
            });
            void this.router.navigate(['/korpa']);
            return;
          }
          this.cart.update(patchesFrom(checks));
        },
        error: () => undefined,
      });
  }

  protected onPlaced(placed: OrderPlaced): void {
    this.confirmationEmail.set(placed.email);
    this.result.set(placed.order);
    this.cart.clear();
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }
}
