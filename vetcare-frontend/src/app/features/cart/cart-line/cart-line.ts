import { Component, EventEmitter, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CartItem } from '../../../core/models/cart-item';
import { QuantityStepperComponent } from '../../../shared/components/quantity-stepper/quantity-stepper';
import { RxBadgeComponent } from '../../../shared/components/rx-badge/rx-badge';
import { formatPrice } from '../../../shared/utils/format-price';
import { CartLineState } from '../cart-api';

export interface CartLineView {
  item: CartItem;
  state: CartLineState;
  previousPrice: number | null;
  blocked: boolean;
  lineTotal: number;
}

@Component({
  selector: 'li[app-cart-line]',
  imports: [RouterLink, QuantityStepperComponent, RxBadgeComponent],
  templateUrl: './cart-line.html',
  styleUrl: './cart-line.scss',
  host: { '[class.blocked]': 'line.blocked', '[class.drawer]': "variant === 'drawer'" },
})
export class CartLineComponent {
  @Input({ required: true }) line!: CartLineView;
  @Input() variant: 'page' | 'drawer' = 'page';
  @Output() quantityChange = new EventEmitter<number>();
  @Output() removed = new EventEmitter<void>();

  protected readonly formatPrice = formatPrice;
}
