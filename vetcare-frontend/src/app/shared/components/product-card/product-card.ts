import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProductCardData } from '../../../core/models/product';
import { formatPrice } from '../../utils/format-price';
import { AddToCartButtonComponent } from '../add-to-cart-button/add-to-cart-button';
import { DiscountBadgeComponent } from '../discount-badge/discount-badge';
import { RxBadgeComponent } from '../rx-badge/rx-badge';

@Component({
  selector: 'app-product-card',
  imports: [RouterLink, DiscountBadgeComponent, AddToCartButtonComponent, RxBadgeComponent],
  templateUrl: './product-card.html',
  styleUrl: './product-card.scss',
})
export class ProductCardComponent {
  @Input({ required: true }) product!: ProductCardData;
  @Input() imgPriority = false;
  @Input() categoryContext: string | null = null;

  protected readonly formatPrice = formatPrice;

  protected get isUnavailable(): boolean {
    return this.product.stockStatus === 'Nedostupno';
  }
}
