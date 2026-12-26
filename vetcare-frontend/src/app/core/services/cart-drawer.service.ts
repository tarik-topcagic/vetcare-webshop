import { Injectable, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

const CART_FLOW_PATH = /^\/(korpa|narudzba)(?=[/?#]|$)/;

@Injectable({ providedIn: 'root' })
export class CartDrawerService {
  private readonly router = inject(Router);

  private readonly _open = signal(false);
  private readonly _requested = signal(false);
  private readonly _available = signal(!CART_FLOW_PATH.test(window.location.pathname));

  readonly isOpen = this._open.asReadonly();
  readonly requested = this._requested.asReadonly();
  readonly available = this._available.asReadonly();

  constructor() {
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => {
        this._available.set(!CART_FLOW_PATH.test(event.urlAfterRedirects));
        this._open.set(false);
      });
  }

  prepare(): void {
    if (this._available()) this._requested.set(true);
  }

  open(): void {
    if (!this._available()) {
      this.router.navigateByUrl('/korpa');
      return;
    }
    this._requested.set(true);
    this._open.set(true);
  }

  close(): void {
    this._open.set(false);
  }
}
