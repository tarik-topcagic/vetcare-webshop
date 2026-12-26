import { Injectable, computed, signal } from '@angular/core';
import { CartItem } from '../models/cart-item';

const STORAGE_KEY = 'vetcare-cart';
export const MAX_QUANTITY_PER_ITEM = 20;
export const MAX_CART_LINES = 30;

export type CartAddOutcome = 'added' | 'max-quantity' | 'cart-full';

export interface CartAddEvent {
  readonly seq: number;
  readonly at: number;
  readonly outcome: CartAddOutcome;
  readonly quantity: number;
  readonly name: string;
  readonly packageSize: string | null;
}

function clampQuantity(value: number): number {
  return Math.max(1, Math.min(MAX_QUANTITY_PER_ITEM, Math.floor(value)));
}

function sanitize(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  const items: CartItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Partial<CartItem>;
    if (typeof item.productId !== 'number' || !Number.isInteger(item.productId) || item.productId <= 0) continue;
    if (typeof item.price !== 'number' || !Number.isFinite(item.price)) continue;
    if (items.some((i) => i.productId === item.productId)) continue;
    items.push({
      productId: item.productId,
      name: typeof item.name === 'string' ? item.name : '',
      slug: typeof item.slug === 'string' ? item.slug : '',
      price: item.price,
      oldPrice: typeof item.oldPrice === 'number' ? item.oldPrice : null,
      packageSize: typeof item.packageSize === 'string' ? item.packageSize : null,
      imageUrl: typeof item.imageUrl === 'string' ? item.imageUrl : null,
      quantity: clampQuantity(typeof item.quantity === 'number' && Number.isFinite(item.quantity) ? item.quantity : 1),
    });
  }
  return items.slice(0, MAX_CART_LINES);
}

function loadFromStorage(): CartItem[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? sanitize(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly _items = signal<CartItem[]>(loadFromStorage());
  private readonly _lastAdd = signal<CartAddEvent | null>(null);
  private addSeq = 0;

  readonly items = this._items.asReadonly();
  readonly lastAdd = this._lastAdd.asReadonly();
  readonly count = computed(() => this._items().reduce((sum, item) => sum + item.quantity, 0));
  readonly subtotal = computed(() =>
    this._items().reduce((sum, item) => sum + item.price * item.quantity, 0),
  );

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (event) => {
        if (event.key === STORAGE_KEY || event.key === null) {
          this._items.set(loadFromStorage());
        }
      });
    }
  }

  add(item: Omit<CartItem, 'quantity'>, quantity = 1): CartAddOutcome {
    const before = this.quantityOf(item.productId);
    const outcome = this.applyAdd(item, quantity);
    this._lastAdd.set({
      seq: ++this.addSeq,
      at: Date.now(),
      outcome,
      quantity: this.quantityOf(item.productId) - before,
      name: item.name,
      packageSize: item.packageSize ?? null,
    });
    return outcome;
  }

  private quantityOf(productId: number): number {
    return this._items().find((i) => i.productId === productId)?.quantity ?? 0;
  }

  private applyAdd(item: Omit<CartItem, 'quantity'>, quantity: number): CartAddOutcome {
    const items = this._items();
    const existing = items.find((i) => i.productId === item.productId);
    if (!existing && items.length >= MAX_CART_LINES) return 'cart-full';
    const limited = (existing?.quantity ?? 0) + Math.floor(quantity) > MAX_QUANTITY_PER_ITEM;
    this._items.set(
      existing
        ? items.map((i) =>
            i.productId === item.productId
              ? { ...i, ...item, quantity: clampQuantity(existing.quantity + quantity) }
              : i,
          )
        : [...items, { ...item, quantity: clampQuantity(quantity) }],
    );
    this.persist();
    return limited ? 'max-quantity' : 'added';
  }

  setQuantity(productId: number, quantity: number): void {
    const clamped = clampQuantity(quantity);
    this._items.update((items) =>
      items.map((i) => (i.productId === productId ? { ...i, quantity: clamped } : i)),
    );
    this.persist();
  }

  update(patches: ReadonlyArray<{ productId: number; patch: Partial<Omit<CartItem, 'productId' | 'quantity'>> }>): void {
    if (patches.length === 0) return;
    this._items.update((items) =>
      items.map((i) => {
        const found = patches.find((p) => p.productId === i.productId);
        return found ? { ...i, ...found.patch } : i;
      }),
    );
    this.persist();
  }

  remove(productId: number): void {
    this._items.update((items) => items.filter((i) => i.productId !== productId));
    this.persist();
  }

  clear(): void {
    this._items.set([]);
    this.persist();
  }

  private persist(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this._items()));
    } catch {
      return;
    }
  }
}
