import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, EventEmitter, Output, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { CartService } from '../../../core/services/cart.service';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { CONTACT_PHONE_DISPLAY, CONTACT_PHONE_HREF } from '../../../shared/data/contact';
import { PhoneInputDirective } from '../../contact/phone-input/phone-input';
import {
  CHECKOUT_FIELD_ORDER,
  CHECKOUT_LIMITS,
  CheckoutErrors,
  CheckoutField,
  CheckoutValues,
  EMPTY_CHECKOUT,
  OrderCreated,
  OrderRequest,
  normalizeCheckout,
  validateCheckout,
} from '../checkout.model';

export interface OrderPlaced {
  order: OrderCreated;
  email: string;
}

@Component({
  selector: 'app-checkout-form',
  imports: [PhoneInputDirective],
  templateUrl: './checkout-form.html',
  styleUrl: './checkout-form.scss',
})
export class CheckoutFormComponent {
  private readonly cart = inject(CartService);
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);

  @Output() placed = new EventEmitter<OrderPlaced>();

  protected readonly limits = CHECKOUT_LIMITS;

  protected readonly values = signal<CheckoutValues>({ ...EMPTY_CHECKOUT });
  protected readonly website = signal('');
  protected readonly touched = signal<Partial<Record<CheckoutField, boolean>>>({});
  protected readonly submitted = signal(false);
  protected readonly serverErrors = signal<CheckoutErrors>({});
  protected readonly sending = signal(false);
  protected readonly clientErrors = computed(() => validateCheckout(this.values()));

  private readonly startedAt = performance.now();

  protected error(key: CheckoutField): string | null {
    const server = this.serverErrors()[key];
    if (server) return server;
    const client = this.clientErrors()[key];
    if (!client) return null;
    if (this.submitted()) return client;
    return this.touched()[key] ? client : null;
  }

  protected invalid(key: CheckoutField): 'true' | null {
    return this.error(key) ? 'true' : null;
  }

  protected describedBy(key: CheckoutField): string | null {
    return this.error(key) ? `checkout-${key}-error` : null;
  }

  protected onInput(key: CheckoutField, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.values.update((v) => ({ ...v, [key]: value }));
    if (this.serverErrors()[key]) {
      this.serverErrors.update((e) => {
        const next = { ...e };
        delete next[key];
        return next;
      });
    }
  }

  protected onWebsiteInput(event: Event): void {
    this.website.set((event.target as HTMLInputElement).value);
  }

  protected touch(key: CheckoutField): void {
    if (!this.touched()[key]) {
      this.touched.update((t) => ({ ...t, [key]: true }));
    }
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.sending()) return;

    this.submitted.set(true);
    this.serverErrors.set({});

    if (this.focusFirstInvalid(this.clientErrors())) return;

    const items = this.cart.items();
    if (items.length === 0) {
      void this.router.navigate(['/korpa']);
      return;
    }

    const values = normalizeCheckout(this.values());
    const payload: OrderRequest = {
      ...values,
      website: this.website(),
      elapsedMs: Math.round(performance.now() - this.startedAt),
      items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
    };

    this.sending.set(true);
    this.http
      .post<OrderCreated>('/api/orders', payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (order) => {
          this.sending.set(false);
          this.toast.dismiss('checkout-send-error');
          this.placed.emit({ order, email: values.email });
        },
        error: (err: HttpErrorResponse) => {
          this.sending.set(false);
          this.handleError(err);
        },
      });
  }

  private handleError(err: HttpErrorResponse): void {
    const fieldErrors = err.status === 400 ? err.error?.errors : null;
    if (fieldErrors && typeof fieldErrors === 'object') {
      const mapped: CheckoutErrors = {};
      let itemsError: string | null = null;
      for (const [key, list] of Object.entries(fieldErrors as Record<string, string[]>)) {
        if (!Array.isArray(list) || list.length === 0) continue;
        if (key === 'items') {
          itemsError = list[0];
        } else if ((CHECKOUT_FIELD_ORDER as readonly string[]).includes(key)) {
          mapped[key as CheckoutField] = list[0];
        }
      }
      this.serverErrors.set(mapped);
      if (itemsError) {
        this.showCartChanged(`${itemsError} Provjerite korpu.`);
        void this.router.navigate(['/korpa']);
        return;
      }
      this.focusFirstInvalid(mapped);
      return;
    }

    if (err.status === 409) {
      const problems: { message?: unknown }[] = Array.isArray(err.error?.problems) ? err.error.problems : [];
      const message =
        problems.length === 1 && typeof problems[0]?.message === 'string'
          ? problems[0].message
          : 'Neke proizvode iz korpe nije moguće naručiti. Provjerite korpu.';
      this.showCartChanged(message);
      void this.router.navigate(['/korpa']);
      return;
    }

    const call = `nazovite apoteku na ${CONTACT_PHONE_DISPLAY}`;
    let message: string;
    if (err.status === 429) {
      message = `Poslali ste previše narudžbi u kratkom vremenu. Pokušajte ponovo kasnije ili ${call}.`;
    } else if (err.status === 0) {
      message = `Nema veze sa serverom. Provjerite internet vezu i pokušajte ponovo ili ${call}.`;
    } else if (err.status === 400 && typeof err.error?.error === 'string') {
      message = err.error.error;
    } else {
      message = `Došlo je do greške pri slanju narudžbe. Pokušajte ponovo za nekoliko minuta ili ${call}.`;
    }
    this.showError(message, 'Narudžba nije poslana');
  }

  private showError(message: string, title: string): void {
    this.toast.error(message, {
      title,
      id: 'checkout-send-error',
      action: { label: 'Nazovi apoteku', onClick: () => window.location.assign(CONTACT_PHONE_HREF) },
    });
  }

  private showCartChanged(message: string): void {
    this.toast.warning(message, {
      title: 'Korpa je promijenjena',
      id: 'checkout-cart-rejected',
      duration: 8000,
      action: { label: 'Nazovi apoteku', onClick: () => window.location.assign(CONTACT_PHONE_HREF) },
    });
  }

  private focusFirstInvalid(errors: CheckoutErrors): boolean {
    const first = CHECKOUT_FIELD_ORDER.find((key) => errors[key]);
    if (!first) return false;
    this.host.nativeElement.querySelector<HTMLElement>(`#checkout-${first}`)?.focus();
    return true;
  }
}
