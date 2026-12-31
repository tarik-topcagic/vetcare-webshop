import { Component, computed, input } from '@angular/core';
import { FREE_DELIVERY_THRESHOLD_KM } from '../../../shared/data/contact';
import { formatPrice } from '../../../shared/utils/format-price';

@Component({
  selector: 'app-free-delivery-bar',
  templateUrl: './free-delivery-bar.html',
  styleUrl: './free-delivery-bar.scss',
})
export class FreeDeliveryBarComponent {
  readonly total = input<number | null>(null);

  private readonly cents = computed(() => {
    const total = this.total();
    return total === null ? null : Math.max(0, Math.round(total * 100));
  });

  protected readonly reached = computed(() => {
    const cents = this.cents();
    return cents !== null && cents >= FREE_DELIVERY_THRESHOLD_KM * 100;
  });

  protected readonly remaining = computed(() => {
    const cents = this.cents() ?? 0;
    return formatPrice((FREE_DELIVERY_THRESHOLD_KM * 100 - cents) / 100);
  });

  protected readonly percent = computed(() => {
    const cents = this.cents() ?? 0;
    return Math.min(100, (cents / (FREE_DELIVERY_THRESHOLD_KM * 100)) * 100);
  });
}
