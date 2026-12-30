import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { CartItem } from '../../core/models/cart-item';
import { StockStatus } from '../../core/models/product';

export interface CartProduct {
  id: number;
  name: string;
  slug: string;
  price: number | null;
  oldPrice: number | null;
  priceOnRequest: boolean;
  stockStatus: StockStatus;
  packageSize: string | null;
  mainImageUrl: string | null;
  orderable: boolean;
  requiresPrescription: boolean;
}

export type CartLineState = 'ok' | 'missing' | 'not-orderable' | 'unavailable';

export interface CartLineCheck {
  productId: number;
  state: CartLineState;
  product: CartProduct | null;
  previousPrice: number | null;
}

@Injectable({ providedIn: 'root' })
export class CartApi {
  private readonly http = inject(HttpClient);

  lookup(ids: number[]): Observable<CartProduct[]> {
    if (ids.length === 0) return of([]);
    return this.http.get<CartProduct[]>('/api/cart/items', { params: { ids: ids.join(',') } });
  }
}

export function checkLines(items: readonly CartItem[], products: readonly CartProduct[]): CartLineCheck[] {
  return items.map((item) => {
    const product = products.find((p) => p.id === item.productId) ?? null;
    let state: CartLineState = 'ok';
    if (!product) {
      state = 'missing';
    } else if (product.stockStatus === 'Nedostupno') {
      state = 'unavailable';
    } else if (!product.orderable || product.price == null) {
      state = 'not-orderable';
    }
    const previousPrice =
      state === 'ok' && product && product.price !== item.price ? item.price : null;
    return { productId: item.productId, state, product, previousPrice };
  });
}

export function patchesFrom(checks: readonly CartLineCheck[]) {
  return checks
    .filter((c) => c.product && c.state === 'ok')
    .map((c) => ({
      productId: c.productId,
      patch: {
        name: c.product!.name,
        slug: c.product!.slug,
        price: c.product!.price!,
        oldPrice: c.product!.oldPrice,
        packageSize: c.product!.packageSize,
        imageUrl: c.product!.mainImageUrl,
        requiresPrescription: c.product!.requiresPrescription === true,
      },
    }));
}
