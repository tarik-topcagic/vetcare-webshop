import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminAuthService } from '../../core/admin-auth.service';
import { AdminNotificationsService } from '../../core/admin-notifications.service';
import { AdminDashboard } from '../../core/models';
import { formatPrice } from '../../../../shared/utils/format-price';

type LoadState = 'loading' | 'error' | 'ready';

@Component({
  selector: 'app-admin-dashboard-page',
  imports: [RouterLink],
  templateUrl: './admin-dashboard-page.html',
  styleUrl: './admin-dashboard-page.scss',
})
export class AdminDashboardPageComponent {
  private readonly auth = inject(AdminAuthService);

  protected readonly state = signal<LoadState>('loading');
  protected readonly dashboard = signal<AdminDashboard | null>(null);
  protected readonly formatPrice = formatPrice;
  private readonly notifications = inject(AdminNotificationsService);
  protected readonly unreadCount = this.notifications.count('unreadMessages');
  protected readonly hasUnread = computed(() => (this.unreadCount() ?? 0) > 0);
  protected readonly newOrdersCount = this.notifications.count('newOrders');
  protected readonly hasNewOrders = computed(() => (this.newOrdersCount() ?? 0) > 0);

  constructor() {
    this.load();
  }

  protected load(): void {
    this.state.set('loading');
    this.auth.getDashboard().subscribe({
      next: (data) => {
        this.dashboard.set(data);
        this.state.set('ready');
      },
      error: () => this.state.set('error'),
    });
  }

  protected stockDotClass(status: string): string {
    if (status === 'Dostupno') return 'dot-ok';
    if (status === 'Ograničene zalihe') return 'dot-warn';
    return 'dot-bad';
  }

  protected problemPillClass(problem: string): string {
    switch (problem) {
      case 'Bez kategorije':
        return 'pill-amber';
      case 'Bez slike':
        return 'pill-purple';
      case 'Bez cijene':
        return 'pill-red';
      case 'Bez opisa':
        return 'pill-blue';
      default:
        return 'pill-default';
    }
  }
}
