import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RxChipComponent } from '../../shared/rx-chip/rx-chip';
import { formatPrice } from '../../../../shared/utils/format-price';
import { AdminOrderLine } from '../../core/admin-orders.models';

@Component({
  selector: 'app-order-lines',
  imports: [RouterLink, RxChipComponent],
  templateUrl: './order-lines.html',
  styleUrl: './order-lines.scss',
})
export class OrderLinesComponent {
  readonly items = input.required<AdminOrderLine[]>();
  readonly total = input.required<number>();

  protected readonly formatPrice = formatPrice;
}
