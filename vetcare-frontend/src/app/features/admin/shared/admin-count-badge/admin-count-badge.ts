import { Component, computed, inject, input } from '@angular/core';
import { ADMIN_NOTIFICATION_FEATURES, AdminNotificationKey } from '../../core/admin-notifications';
import { AdminNotificationsService } from '../../core/admin-notifications.service';

const BADGE_CAP = 9;

@Component({
  selector: 'app-admin-count-badge',
  template: `
    @if (count() > 0) {
      <span class="count-badge" aria-hidden="true">{{ text() }}</span>
      <span class="visually-hidden">, {{ label() }}</span>
    }
  `,
  styleUrl: './admin-count-badge.scss',
})
export class AdminCountBadgeComponent {
  private readonly notifications = inject(AdminNotificationsService);
  private readonly features = inject(ADMIN_NOTIFICATION_FEATURES, { optional: true }) ?? [];

  readonly feature = input.required<AdminNotificationKey>();

  protected readonly count = computed(() => this.notifications.count(this.feature())() ?? 0);
  protected readonly text = computed(() => (this.count() > BADGE_CAP ? `${BADGE_CAP}+` : String(this.count())));
  protected readonly label = computed(() => {
    const feature = this.features.find((f) => f.key === this.feature());
    return feature ? feature.describe(this.count()) : String(this.count());
  });
}
