import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class SaleVisibilityService {
  private readonly hasVisibleSalesSignal = signal(false);
  readonly hasVisibleSales = this.hasVisibleSalesSignal.asReadonly();

  setHasVisibleSales(value: boolean): void {
    this.hasVisibleSalesSignal.set(value);
  }
}
