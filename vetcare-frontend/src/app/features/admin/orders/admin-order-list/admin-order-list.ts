import { Component, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { formatPrice } from '../../../../shared/utils/format-price';
import { AdminOrderListItem } from '../../core/admin-orders.models';
import { formatMessageDate } from '../../core/message-labels';
import { linesLabel, piecesLabel } from '../../core/order-labels';
import { OrderEmailStateComponent } from '../order-email-state/order-email-state';
import { OrderStatusChipComponent } from '../order-status-chip/order-status-chip';
import { RxChipComponent } from '../../shared/rx-chip/rx-chip';

@Component({
  selector: 'app-admin-order-list',
  imports: [RouterLink, OrderStatusChipComponent, OrderEmailStateComponent, RxChipComponent],
  templateUrl: './admin-order-list.html',
  styleUrl: './admin-order-list.scss',
})
export class AdminOrderListComponent {
  private readonly router = inject(Router);

  readonly items = input.required<AdminOrderListItem[]>();
  readonly returnTo = input.required<string>();

  protected readonly formatDate = formatMessageDate;
  protected readonly formatPrice = formatPrice;
  protected readonly linesLabel = linesLabel;
  protected readonly piecesLabel = piecesLabel;

  protected onRowClick(event: MouseEvent, item: AdminOrderListItem): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('a, button')) return;
    if (window.getSelection()?.toString()) return;
    this.router.navigate(['/admin/narudzbe', item.id], { queryParams: { returnTo: this.returnTo() } });
  }
}
