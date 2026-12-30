import { Component, Input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CartItem } from '../../../core/models/cart-item';
import { RxBadgeComponent } from '../../../shared/components/rx-badge/rx-badge';
import { RxCartNoticeComponent } from '../../../shared/components/rx-badge/rx-cart-notice';
import { formatPrice } from '../../../shared/utils/format-price';

@Component({
  selector: 'app-order-summary',
  imports: [RouterLink, RxBadgeComponent, RxCartNoticeComponent],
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

  protected get hasPrescription(): boolean {
    return this.lines.some((l) => l.requiresPrescription === true);
  }
}
