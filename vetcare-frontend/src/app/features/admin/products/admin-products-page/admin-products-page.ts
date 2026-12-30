import { AfterViewInit, Component, ElementRef, HostListener, ViewChild, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap, tap } from 'rxjs';
import { StockStatus } from '../../../../core/models/product';
import { daysUntilLabel } from '../../../../shared/utils/days-until-label';
import { formatDateBsCompact } from '../../../../shared/utils/format-date-bs';
import { formatPrice } from '../../../../shared/utils/format-price';
import { AdminProductsService } from '../../core/admin-products.service';
import { AdminSelectComponent, AdminSelectOption } from '../../shared/admin-select/admin-select';
import { STOCK_OPTIONS } from '../../shared/admin-select/stock-options';
import { RxChipComponent } from '../../shared/rx-chip/rx-chip';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import {
  AdminCategory,
  AdminProductListItem,
  AdminProductsQuery,
  AdminProductsResult,
  AdminProductSort,
  AdminProductStatus,
} from '../../core/models';

type LoadState = 'loading' | 'error' | 'ready';

const PAGE_SIZE = 20;

const STATUS_CHIPS: { value: AdminProductStatus; label: string }[] = [
  { value: 'all', label: 'Svi' },
  { value: 'active', label: 'Aktivni' },
  { value: 'hidden', label: 'Sakriveni' },
  { value: 'onSale', label: 'Na akciji' },
  { value: 'unavailable', label: 'Nedostupni' },
  { value: 'limited', label: 'Ograničene zalihe' },
  { value: 'priceOnRequest', label: 'Na upit' },
  { value: 'featured', label: 'Izdvojeni' },
  { value: 'noImage', label: 'Bez slike' },
  { value: 'noCategory', label: 'Bez kategorije' },
  { value: 'attention', label: 'Traže pažnju' },
];

const SORT_OPTIONS: AdminSelectOption[] = [
  { value: 'name-asc', label: 'Naziv (A-Ž)' },
  { value: 'name-desc', label: 'Naziv (Ž-A)' },
  { value: 'price-asc', label: 'Cijena (niža prvo)' },
  { value: 'price-desc', label: 'Cijena (viša prvo)' },
  { value: 'newest', label: 'Najnovije' },
  { value: 'updated', label: 'Nedavno izmijenjeno' },
];

@Component({
  selector: 'app-admin-products-page',
  imports: [RouterLink, AdminSelectComponent, RxChipComponent],
  templateUrl: './admin-products-page.html',
  styleUrl: './admin-products-page.scss',
})
export class AdminProductsPageComponent implements AfterViewInit {
  @ViewChild('chipsScroll') private readonly chipsScrollRef?: ElementRef<HTMLDivElement>;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly productsService = inject(AdminProductsService);
  private readonly toastService = inject(ToastService);

  protected readonly statusChips = STATUS_CHIPS;
  protected readonly sortOptions = SORT_OPTIONS;
  protected readonly stockOptions = STOCK_OPTIONS;
  protected readonly skeletonRows = Array.from({ length: 8 });
  protected readonly formatPrice = formatPrice;

  protected readonly state = signal<LoadState>('loading');
  protected readonly result = signal<AdminProductsResult | null>(null);
  protected readonly categories = signal<AdminCategory[]>([]);
  protected readonly pendingIds = signal<ReadonlySet<number>>(new Set());

  protected readonly searchInput = signal('');
  protected readonly currentCategory = signal('');
  protected readonly currentStatus = signal<AdminProductStatus>('all');
  protected readonly currentSort = signal<AdminProductSort>('name-asc');
  protected readonly currentPage = signal(1);

  protected readonly categoryOptions = computed<AdminSelectOption[]>(() => [
    { value: '', label: 'Sve kategorije' },
    ...this.categories().map((c) => ({ value: c.slug, label: c.name })),
  ]);

  protected readonly chipsCanScrollLeft = signal(false);
  protected readonly chipsCanScrollRight = signal(false);
  protected readonly currentListUrl = signal(this.router.url);

  protected readonly totalPages = computed(() => Math.max(1, this.result()?.totalPages ?? 1));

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
  private chipDragging = false;
  private chipDragMoved = false;
  private chipDragStartX = 0;
  private chipDragStartScrollLeft = 0;

  constructor() {
    this.productsService.getCategories().subscribe({
      next: (cats) => this.categories.set(cats),
      error: () => {
      },
    });

    this.search$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((q) => this.navigateWithParams({ q: q || null, page: null }));

    this.route.queryParamMap
      .pipe(
        tap((params) => {
          this.syncStateFromParams(params);
          this.currentListUrl.set(this.router.url);
        }),
        switchMap((params) =>
          this.productsService.getProducts(this.paramsToQuery(params)).pipe(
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
        this.result.set(res);
        this.state.set('ready');
        this.afterRender(() => {
          this.scrollActiveChipIntoView();
          this.updateChipsFade();
        });
      });
  }

  ngAfterViewInit(): void {
    this.afterRender(() => {
      this.scrollActiveChipIntoView();
      this.updateChipsFade();
    });

    document.fonts?.ready?.then(() => {
      this.scrollActiveChipIntoView();
      this.updateChipsFade();
    });
  }

  private afterRender(fn: () => void): void {
    requestAnimationFrame(() => requestAnimationFrame(fn));
  }

  @HostListener('window:resize')
  protected onWindowResize(): void {
    this.updateChipsFade();
  }

  @HostListener('window:pointermove', ['$event'])
  protected onWindowPointerMove(event: PointerEvent): void {
    if (!this.chipDragging) return;
    const el = this.chipsScrollRef?.nativeElement;
    if (!el) return;
    const dx = event.clientX - this.chipDragStartX;
    if (Math.abs(dx) > 4) {
      this.chipDragMoved = true;
    }
    el.scrollLeft = this.chipDragStartScrollLeft - dx;
  }

  @HostListener('window:pointerup')
  protected onWindowPointerUp(): void {
    this.chipDragging = false;
  }

  protected onChipsPointerDown(event: PointerEvent): void {
    const el = this.chipsScrollRef?.nativeElement;
    if (!el) return;
    this.chipDragging = true;
    this.chipDragMoved = false;
    this.chipDragStartX = event.clientX;
    this.chipDragStartScrollLeft = el.scrollLeft;
  }

  protected onChipsWheel(event: WheelEvent): void {
    const el = this.chipsScrollRef?.nativeElement;
    if (!el) return;
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
      event.preventDefault();
      el.scrollLeft += event.deltaY;
    }
  }

  protected onChipClick(event: MouseEvent, status: AdminProductStatus): void {
    if (this.chipDragMoved) {
      event.preventDefault();
      event.stopPropagation();
      this.chipDragMoved = false;
      return;
    }
    this.onStatusChange(status);
  }

  protected updateChipsFade(): void {
    const el = this.chipsScrollRef?.nativeElement;
    if (!el) return;
    this.chipsCanScrollLeft.set(el.scrollLeft > 2);
    this.chipsCanScrollRight.set(el.scrollWidth - el.clientWidth - el.scrollLeft > 2);
  }

  private scrollActiveChipIntoView(): void {
    const el = this.chipsScrollRef?.nativeElement;
    if (!el) return;
    const active = el.querySelector<HTMLElement>('.chip.active');
    if (!active) return;

    const activeLeft = active.offsetLeft;
    const activeRight = activeLeft + active.offsetWidth;
    const viewLeft = el.scrollLeft;
    const viewRight = viewLeft + el.clientWidth;

    if (activeRight > viewRight) {
      el.scrollLeft = activeRight - el.clientWidth + 8;
    } else if (activeLeft < viewLeft) {
      el.scrollLeft = Math.max(0, activeLeft - 8);
    }
  }

  protected load(): void {
    this.router.navigate([], { relativeTo: this.route, queryParamsHandling: 'merge' });
  }

  protected onSearchInput(value: string): void {
    this.searchInput.set(value);
    this.search$.next(value.trim());
  }

  protected clearSearch(): void {
    this.searchInput.set('');
    this.search$.next('');
  }

  protected onCategoryChange(value: string): void {
    this.navigateWithParams({ category: value || null, page: null });
  }

  protected onStatusChange(status: AdminProductStatus): void {
    this.navigateWithParams({ status: status === 'all' ? null : status, page: null });
  }

  protected onSortChange(value: string): void {
    this.navigateWithParams({ sort: value === 'name-asc' ? null : value, page: null });
  }

  protected goToPage(page: number): void {
    if (page < 1 || page > this.totalPages()) return;
    this.navigateWithParams({ page: page === 1 ? null : page });
    document.getElementById('admin-products-top')?.scrollIntoView({ block: 'start' });
  }

  protected resetFilters(): void {
    this.searchInput.set('');
    this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  protected hasActiveFilters(): boolean {
    return !!(this.searchInput() || this.currentCategory() || this.currentStatus() !== 'all');
  }

  protected saleBadgeText(item: AdminProductListItem): string {
    let text = 'Akcija';
    if (item.discountPercent != null) text += ` -${item.discountPercent}%`;
    if (item.saleEndsOn) text += ` do ${formatDateBsCompact(item.saleEndsOn)}`;
    return text;
  }

  protected upcomingBadgeText(item: AdminProductListItem): string {
    const days = item.daysUntilStart != null ? daysUntilLabel(item.daysUntilStart) : '';
    const date = item.saleStartsOn ? ` (${formatDateBsCompact(item.saleStartsOn)})` : '';
    return `Akcija počinje ${days}${date}`;
  }

  protected statusCount(status: AdminProductStatus): number | null {
    const counts = this.result()?.statusCounts;
    return counts ? counts[status] ?? null : null;
  }

  protected isPending(id: number): boolean {
    return this.pendingIds().has(id);
  }

  protected toggleActive(item: AdminProductListItem): void {
    this.patch(item.id, { isActive: !item.isActive }, { isActive: item.isActive });
  }

  protected toggleFeatured(item: AdminProductListItem): void {
    this.patch(item.id, { isFeatured: !item.isFeatured }, { isFeatured: item.isFeatured });
  }

  protected changeStock(item: AdminProductListItem, stockStatus: StockStatus): void {
    if (stockStatus === item.stockStatus) return;
    this.patch(item.id, { stockStatus }, { stockStatus: item.stockStatus });
  }

  private patch(
    id: number,
    optimistic: Partial<AdminProductListItem>,
    rollback: Partial<AdminProductListItem>,
  ): void {
    if (this.isPending(id)) return;

    this.setPending(id, true);
    this.updateItem(id, optimistic);

    this.productsService.quickUpdate(id, optimistic).subscribe({
      next: (updated) => {
        this.updateItem(id, updated);
        this.setPending(id, false);
      },
      error: () => {
        this.updateItem(id, rollback);
        this.setPending(id, false);
        this.toastService.error('Greška pri izmjeni. Pokušajte ponovo.');
      },
    });
  }

  private updateItem(id: number, patch: Partial<AdminProductListItem>): void {
    this.result.update((res) => {
      if (!res) return res;
      return {
        ...res,
        items: res.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
      };
    });
  }

  private setPending(id: number, pending: boolean): void {
    this.pendingIds.update((set) => {
      const next = new Set(set);
      if (pending) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  private syncStateFromParams(params: ParamMap): void {
    this.searchInput.set(params.get('q') ?? '');
    this.currentCategory.set(params.get('category') ?? '');
    this.currentStatus.set((params.get('status') as AdminProductStatus) || 'all');
    this.currentSort.set((params.get('sort') as AdminProductSort) || 'name-asc');
    this.currentPage.set(Number(params.get('page')) || 1);
    this.state.set('loading');
  }

  private paramsToQuery(params: ParamMap): AdminProductsQuery {
    return {
      q: params.get('q') || undefined,
      category: params.get('category') || undefined,
      status: (params.get('status') as AdminProductStatus) || undefined,
      sort: (params.get('sort') as AdminProductSort) || undefined,
      page: Number(params.get('page')) || 1,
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
