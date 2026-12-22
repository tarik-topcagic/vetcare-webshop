import { InjectionToken } from '@angular/core';

export interface AdminNotificationsSummary {
  unreadMessages: number;
}

export type AdminNotificationKey = keyof AdminNotificationsSummary;

export const ADMIN_NOTIFICATION_KEYS: readonly AdminNotificationKey[] = ['unreadMessages'];

export interface AdminNotificationFeature {
  key: AdminNotificationKey;
  describe(count: number): string;
  announce(added: number): void;
}

export const ADMIN_NOTIFICATION_FEATURES = new InjectionToken<readonly AdminNotificationFeature[]>(
  'ADMIN_NOTIFICATION_FEATURES',
);
