import { Component, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { Subject, catchError, combineLatest, debounceTime, distinctUntilChanged, map, of, startWith, switchMap, tap } from 'rxjs';
import { AdminNotificationsService } from '../../core/admin-notifications.service';
import { AdminOrdersQuery, AdminOrdersResult } from '../../core/admin-orders.models';
import { AdminOrdersService } from '../../core/admin-orders.service';
import { ORDER_STATUSES, OrderStatus, isOrderStatus, newOrdersCountLabel } from '../../core/order-labels';
import { AdminOrderListComponent } from '../admin-order-list/admin-order-list';

type LoadState = 'loading' | 'error' | 'ready';

interface StatusChip {
  value: OrderStatus | null;
  label: string;
}

const PAGE_SIZE = 20;

const STATUS_CHIPS: readonly StatusChip[] = [
  { value: null, label: 'Sve' },
  ...ORDER_STATUSES.map((status) => ({ value: status, label: status })),
];

@Component({
  selector: 'app-admin-orders-page',
  imports: [AdminOrderListComponent],
  templateUrl: './admin-orders-page.html',
  styleUrl: './admin-orders-page.scss',
})
export class AdminOrdersPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly ordersService = inject(AdminOrdersService);
  private readonly notifications = inject(AdminNotificationsService);
  private readonly newOrdersNotifications = this.notifications.count('newOrders');
  private readonly newOrderEvents = this.notifications.increases('newOrders');

  protected readonly skeletonRows = Array.from({ length: 6 });
  protected readonly statusChips = STATUS_CHIPS;

  protected readonly state = signal<LoadState>('loading');
  protected readonly result = signal<AdminOrdersResult | null>(null);
  protected readonly searchInput = signal('');
  protected readonly activeStatus = signal<OrderStatus | null>(null);
  protected readonly currentPage = signal(1);
  protected readonly hasNewOrders = signal(false);
  protected readonly currentListUrl = signal(this.router.url);

  protected readonly newCount = computed(() => this.newOrdersNotifications() ?? this.result()?.newOrders ?? 0);
  protected readonly newLabel = computed(() => newOrdersCountLabel(this.newCount()));
  protected readonly totalPages = computed(() => Math.max(1, this.result()?.totalPages ?? 1));
  protected readonly hasFilters = computed(() => !!this.searchInput().trim() || this.activeStatus() !== null);

  protected readonly rangeStart = computed(() => {
    const res = this.result();
    if (!res || res.total === 0) return 0;
    return (res.page - 1) * res.pageSize + 1;
  });

  protected readonly rangeEnd = computed(() => {
    const res = this.result();
    if (!res) return 0;
    return Math.min(res.page * res.pageSize, res.total);
  });

  private readonly search$ = new Subject<string>();
  private readonly reload$ = new Subject<void>();
  private seenArrivals = this.newOrderEvents();

  constructor() {
    this.search$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((q) => this.navigateWithParams({ q: q || null, page: null }));

    combineLatest([this.route.queryParamMap, this.reload$.pipe(startWith(undefined))])
      .pipe(
        map(([params]) => params),
        tap((params) => {
          this.syncStateFromParams(params);
          this.currentListUrl.set(this.router.url);
        }),
        switchMap((params) =>
          this.ordersService.getOrders(this.paramsToQuery(params)).pipe(
            catchError(() => {
              this.state.set('error');
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((res) => {
        if (!res) return;
        if (res.items.length === 0 && res.total > 0 && res.page > 1) {
          this.navigateWithParams({ page: res.totalPages > 1 ? res.totalPages : null });
          return;
        }
        this.seenArrivals = this.newOrderEvents();
        this.hasNewOrders.set(false);
        this.result.set(res);
        this.state.set('ready');
      });

    effect(() => {
      const arrivals = this.newOrderEvents();
      if (arrivals !== this.seenArrivals && this.state() !== 'loading') {
        this.hasNewOrders.set(true);
      }
    });
  }

  protected chipCount(chip: StatusChip): number {
    return this.result()?.statusCounts[chip.value ?? 'all'] ?? 0;
  }

  protected onSearchInput(value: string): void {
    this.searchInput.set(value);
    this.search$.next(value.trim());
  }

  protected clearSearch(): void {
    this.searchInput.set('');
    this.search$.next('');
  }

  protected selectStatus(status: OrderStatus | null): void {
    if (status === this.activeStatus()) return;
    this.navigateWithParams({ status, page: null });
  }

  protected resetFilters(): void {
    this.searchInput.set('');
    this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  protected goToPage(page: number): void {
    if (page < 1 || page > this.totalPages()) return;
    this.navigateWithParams({ page: page === 1 ? null : page });
    document.getElementById('admin-orders-top')?.scrollIntoView({ block: 'start' });
  }

  protected reload(): void {
    if (this.currentPage() !== 1) {
      this.navigateWithParams({ page: null });
    } else {
      this.reload$.next();
    }
  }

  private syncStateFromParams(params: ParamMap): void {
    this.searchInput.set(params.get('q') ?? '');
    const status = params.get('status');
    this.activeStatus.set(isOrderStatus(status) ? status : null);
    this.currentPage.set(Math.max(1, Math.floor(Number(params.get('page'))) || 1));
    this.state.set('loading');
  }

  private paramsToQuery(params: ParamMap): AdminOrdersQuery {
    const status = params.get('status');
    return {
      q: params.get('q')?.trim() || undefined,
      status: isOrderStatus(status) ? status : undefined,
      page: Math.max(1, Math.floor(Number(params.get('page'))) || 1),
      pageSize: PAGE_SIZE,
    };
  }

  private navigateWithParams(patch: Record<string, string | number | null>): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: patch,
      queryParamsHandling: 'merge',
    });
  }
}
