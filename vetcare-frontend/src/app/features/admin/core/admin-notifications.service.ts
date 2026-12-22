import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, Signal, computed, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import {
  ADMIN_NOTIFICATION_KEYS,
  AdminNotificationFeature,
  AdminNotificationKey,
  AdminNotificationsSummary,
} from './admin-notifications';

export const NOTIFICATIONS_POLL_INTERVAL_MS = 60_000;

const SUMMARY_URL = '/api/admin/notifications/summary';

type CountMap = Record<AdminNotificationKey, number | null>;
type NumberMap = Record<AdminNotificationKey, number>;

function fill<T>(value: T): Record<AdminNotificationKey, T> {
  return Object.fromEntries(ADMIN_NOTIFICATION_KEYS.map((key) => [key, value])) as Record<AdminNotificationKey, T>;
}

@Injectable({ providedIn: 'root' })
export class AdminNotificationsService {
  private readonly http = inject(HttpClient);

  private readonly countsSignal = signal<CountMap>(fill<number | null>(null));
  private readonly increasesSignal = signal<NumberMap>(fill(0));
  private readonly countViews = new Map<AdminNotificationKey, Signal<number | null>>();
  private readonly increaseViews = new Map<AdminNotificationKey, Signal<number>>();
  private readonly versions: NumberMap = fill(0);

  readonly total = computed(() =>
    ADMIN_NOTIFICATION_KEYS.reduce((sum, key) => sum + (this.countsSignal()[key] ?? 0), 0),
  );

  private features: readonly AdminNotificationFeature[] = [];
  private running = false;
  private inFlight: Subscription | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  private readonly onVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') {
      this.clearTimer();
    } else {
      this.refresh();
    }
  };

  count(key: AdminNotificationKey): Signal<number | null> {
    let view = this.countViews.get(key);
    if (!view) {
      view = computed(() => this.countsSignal()[key]);
      this.countViews.set(key, view);
    }
    return view;
  }

  increases(key: AdminNotificationKey): Signal<number> {
    let view = this.increaseViews.get(key);
    if (!view) {
      view = computed(() => this.increasesSignal()[key]);
      this.increaseViews.set(key, view);
    }
    return view;
  }

  start(features: readonly AdminNotificationFeature[]): void {
    if (this.running) return;
    this.features = features;
    this.running = true;
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.refresh();
  }

  stop(): void {
    this.running = false;
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.clearTimer();
    this.inFlight?.unsubscribe();
    this.inFlight = null;
    for (const key of ADMIN_NOTIFICATION_KEYS) this.versions[key]++;
    this.countsSignal.set(fill<number | null>(null));
  }

  refresh(): void {
    if (!this.running || this.inFlight || document.visibilityState === 'hidden') return;

    this.clearTimer();
    const requestVersions = { ...this.versions };

    this.inFlight = this.http.get<AdminNotificationsSummary>(SUMMARY_URL).subscribe({
      next: (summary) => {
        this.inFlight = null;
        this.applyPolled(summary, requestVersions);
        this.schedule();
      },
      error: (error: unknown) => {
        this.inFlight = null;
        if (error instanceof HttpErrorResponse && error.status === 401) {
          this.stop();
          return;
        }
        this.schedule();
      },
    });
  }

  setCount(key: AdminNotificationKey, count: number): void {
    this.versions[key]++;
    this.countsSignal.update((counts) => ({ ...counts, [key]: Math.max(0, count) }));
  }

  private applyPolled(summary: AdminNotificationsSummary, requestVersions: NumberMap): void {
    const previous = this.countsSignal();
    const next: CountMap = { ...previous };
    const increased: { key: AdminNotificationKey; added: number }[] = [];

    for (const key of ADMIN_NOTIFICATION_KEYS) {
      if (requestVersions[key] !== this.versions[key]) continue;
      const value = Math.max(0, Number(summary[key]) || 0);
      const before = previous[key];
      next[key] = value;
      if (before !== null && value > before) {
        increased.push({ key, added: value - before });
      }
    }

    this.countsSignal.set(next);

    if (increased.length > 0) {
      this.increasesSignal.update((counts) => {
        const updated = { ...counts };
        for (const { key } of increased) updated[key]++;
        return updated;
      });
      for (const { key, added } of increased) {
        this.features.find((feature) => feature.key === key)?.announce(added);
      }
    }
  }

  private schedule(): void {
    this.clearTimer();
    if (!this.running || document.visibilityState === 'hidden') return;
    this.timer = setTimeout(() => this.refresh(), NOTIFICATIONS_POLL_INTERVAL_MS);
  }

  private clearTimer(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
