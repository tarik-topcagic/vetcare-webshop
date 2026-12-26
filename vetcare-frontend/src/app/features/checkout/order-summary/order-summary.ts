import { Component, Input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CartItem } from '../../../core/models/cart-item';
import { formatPrice } from '../../../shared/utils/format-price';

@Component({
  selector: 'app-order-summary',
  imports: [RouterLink],
  templateUrl: './order-summary.html',
  styleUrl: './order-summary.scss',
})
export class OrderSummaryComponent {
  @Input({ required: true }) lines: readonly CartItem[] = [];
  @Input({ required: true }) total = 0;

  protected readonly formatPrice = formatPrice;
  protected readonly collapsedCount = 2;
  protected readonly collapseFrom = 4;
  protected readonly expanded = signal(false);
}
