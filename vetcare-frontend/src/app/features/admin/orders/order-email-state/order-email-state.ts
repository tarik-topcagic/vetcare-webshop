import { Component, computed, input } from '@angular/core';
import { OrderEmailState, orderEmailSummary } from '../../core/order-labels';

@Component({
  selector: 'app-order-email-state',
  template: `
    <span class="email-state" [class]="'tone-' + summary().tone" [title]="summary().detail">
      @if (summary().tone === 'warn') {
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
          <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
          <line x1="12" y1="9" x2="12" y2="13"/>
          <line x1="12" y1="17" x2="12.01" y2="17"/>
        </svg>
      } @else {
        <span class="dot" aria-hidden="true"></span>
      }
      <span class="visually-hidden">E-mail: </span>{{ summary().text }}
      <span class="visually-hidden">. {{ summary().detail }}</span>
    </span>
  `,
  styleUrl: './order-email-state.scss',
})
export class OrderEmailStateComponent {
  readonly owner = input.required<OrderEmailState>();
  readonly customer = input.required<OrderEmailState>();

  protected readonly summary = computed(() => orderEmailSummary(this.owner(), this.customer()));
}
