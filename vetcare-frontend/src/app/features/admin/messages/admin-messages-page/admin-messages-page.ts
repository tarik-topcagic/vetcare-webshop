import { Component, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { Subject, catchError, combineLatest, debounceTime, distinctUntilChanged, map, of, startWith, switchMap, tap } from 'rxjs';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { AdminMessagesService } from '../../core/admin-messages.service';
import { AdminNotificationsService } from '../../core/admin-notifications.service';
import { unreadCountLabel } from '../../core/message-labels';
import { AdminMessagesQuery, AdminMessagesResult } from '../../core/models';
import { AdminMessageListComponent } from '../admin-message-list/admin-message-list';

type LoadState = 'loading' | 'error' | 'ready';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-admin-messages-page',
  imports: [AdminMessageListComponent],
  templateUrl: './admin-messages-page.html',
  styleUrl: './admin-messages-page.scss',
})
export class AdminMessagesPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly messagesService = inject(AdminMessagesService);
  private readonly notifications = inject(AdminNotificationsService);
  private readonly unreadNotifications = this.notifications.count('unreadMessages');
  private readonly newMessageEvents = this.notifications.increases('unreadMessages');
  private readonly toastService = inject(ToastService);

  protected readonly skeletonRows = Array.from({ length: 6 });

  protected readonly state = signal<LoadState>('loading');
  protected readonly result = signal<AdminMessagesResult | null>(null);
  protected readonly searchInput = signal('');
  protected readonly unreadOnly = signal(false);
  protected readonly currentPage = signal(1);
  protected readonly markingAll = signal(false);
  protected readonly hasNewMessages = signal(false);
  protected readonly currentListUrl = signal(this.router.url);

  protected readonly unreadCount = computed(() => this.unreadNotifications() ?? this.result()?.unreadCount ?? 0);
  protected readonly unreadLabel = computed(() => unreadCountLabel(this.unreadCount()));
  protected readonly totalPages = computed(() => Math.max(1, this.result()?.totalPages ?? 1));
  protected readonly hasFilters = computed(() => !!this.searchInput().trim() || this.unreadOnly());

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
  private seenArrivals = this.newMessageEvents();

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
          this.messagesService.getMessages(this.paramsToQuery(params)).pipe(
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
        this.seenArrivals = this.newMessageEvents();
        this.hasNewMessages.set(false);
        this.result.set(res);
        this.state.set('ready');
      });

    effect(() => {
      const arrivals = this.newMessageEvents();
      if (arrivals !== this.seenArrivals && this.state() !== 'loading') {
        this.hasNewMessages.set(true);
      }
    });
  }

  protected onSearchInput(value: string): void {
    this.searchInput.set(value);
    this.search$.next(value.trim());
  }

  protected clearSearch(): void {
    this.searchInput.set('');
    this.search$.next('');
  }

  protected toggleUnreadOnly(): void {
    this.navigateWithParams({ unread: this.unreadOnly() ? null : 1, page: null });
  }

  protected resetFilters(): void {
    this.searchInput.set('');
    this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  protected goToPage(page: number): void {
    if (page < 1 || page > this.totalPages()) return;
    this.navigateWithParams({ page: page === 1 ? null : page });
    document.getElementById('admin-messages-top')?.scrollIntoView({ block: 'start' });
  }

  protected reload(): void {
    if (this.currentPage() !== 1) {
      this.navigateWithParams({ page: null });
    } else {
      this.reload$.next();
    }
  }

  protected markAllRead(): void {
    if (this.markingAll() || this.unreadCount() === 0) return;
    this.markingAll.set(true);

    this.messagesService.markAllRead().subscribe({
      next: () => {
        this.markingAll.set(false);
        this.toastService.success('Sve poruke su označene kao pročitane.');
        if (this.unreadOnly()) {
          this.reload$.next();
        } else {
          this.result.update((res) =>
            res ? { ...res, unreadCount: 0, items: res.items.map((it) => ({ ...it, isRead: true })) } : res,
          );
        }
      },
      error: () => {
        this.markingAll.set(false);
        this.toastService.error('Greška pri označavanju poruka. Pokušajte ponovo.');
      },
    });
  }

  private syncStateFromParams(params: ParamMap): void {
    this.searchInput.set(params.get('q') ?? '');
    this.unreadOnly.set(params.get('unread') === '1');
    this.currentPage.set(Math.max(1, Math.floor(Number(params.get('page'))) || 1));
    this.state.set('loading');
  }

  private paramsToQuery(params: ParamMap): AdminMessagesQuery {
    return {
      q: params.get('q')?.trim() || undefined,
      unread: params.get('unread') === '1' || undefined,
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
