import { Component, Input, inject } from '@angular/core';
import { ProductCardData } from '../../../core/models/product';
import { CartService } from '../../../core/services/cart.service';

@Component({
  selector: 'button[app-add-to-cart]',
  template: `{{ label }}`,
  styleUrl: './add-to-cart-button.scss',
  host: {
    type: 'button',
    '[disabled]': '!canAdd',
    '(click)': 'add()',
  },
})
export class AddToCartButtonComponent {
  @Input({ required: true }) product!: ProductCardData;
  @Input() source: Element | null = null;

  private readonly cartService = inject(CartService);

  private get isUnavailable(): boolean {
    return this.product.stockStatus === 'Nedostupno';
  }

  protected get canAdd(): boolean {
    return !this.product.priceOnRequest && !this.isUnavailable;
  }

  protected get label(): string {
    if (this.isUnavailable) return 'Nedostupno';
    return this.product.priceOnRequest ? 'Pozovite nas' : 'Dodaj u korpu';
  }

  protected add(): void {
    if (!this.canAdd || this.product.price == null) return;
    this.cartService.add({
      productId: this.product.id,
      name: this.product.name,
      slug: this.product.slug,
      price: this.product.price,
      oldPrice: this.product.oldPrice,
      packageSize: this.product.packageSize,
      imageUrl: this.product.mainImageUrl,
      requiresPrescription: this.product.requiresPrescription === true,
    }, 1, this.source);
  }
}
