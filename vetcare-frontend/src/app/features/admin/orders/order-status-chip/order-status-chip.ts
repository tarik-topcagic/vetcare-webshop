import { Component, computed, input } from '@angular/core';
import { orderStatusClass } from '../../core/order-labels';

@Component({
  selector: 'app-order-status-chip',
  template: `<span class="status-chip" [class]="statusClass()"><span class="visually-hidden">Status: </span>{{ status() }}</span>`,
  styleUrl: './order-status-chip.scss',
})
export class OrderStatusChipComponent {
  readonly status = input.required<string>();

  protected readonly statusClass = computed(() => orderStatusClass(this.status()));
}
