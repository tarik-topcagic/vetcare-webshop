import { Component, DestroyRef, ElementRef, HostListener, ViewChild, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AdminAuthService } from '../../core/admin-auth.service';
import { ADMIN_NOTIFICATION_FEATURES } from '../../core/admin-notifications';
import { AdminNotificationsService } from '../../core/admin-notifications.service';
import { AdminCountBadgeComponent } from '../../shared/admin-count-badge/admin-count-badge';
import { ToastContainerComponent } from '../../../../shared/components/toast/toast-container';

const DESKTOP_BREAKPOINT = 920;

type ProductsSubItem = 'list' | 'new' | null;

function isProductsRoute(url: string): boolean {
  return url.split('?')[0].startsWith('/admin/proizvodi');
}

function isProductsListRoute(url: string): boolean {
  return url.split('?')[0] === '/admin/proizvodi';
}

function computeActiveProductsSubItem(url: string): ProductsSubItem {
  const path = url.split('?')[0];
  if (path === '/admin/proizvodi') {
    return 'list';
  }
  if (path === '/admin/proizvodi/novi') {
    return 'new';
  }
  if (path.startsWith('/admin/proizvodi/')) {
    return 'list';
  }
  return null;
}

@Component({
  selector: 'app-admin-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, ToastContainerComponent, AdminCountBadgeComponent],
  templateUrl: './admin-layout.html',
  styleUrl: './admin-layout.scss',
})
export class AdminLayoutComponent {
  @ViewChild('sidebarRoot', { static: true }) private sidebarRootRef!: ElementRef<HTMLElement>;
  @ViewChild('burgerBtn') private burgerBtnRef!: ElementRef<HTMLButtonElement>;
  @ViewChild('closeBtn') private closeBtnRef?: ElementRef<HTMLButtonElement>;

  private readonly auth = inject(AdminAuthService);
  private readonly router = inject(Router);
  private readonly notifications = inject(AdminNotificationsService);
  private readonly notificationFeatures = inject(ADMIN_NOTIFICATION_FEATURES, { optional: true }) ?? [];

  protected readonly hasNotifications = computed(() => this.notifications.total() > 0);
  protected readonly burgerLabel = computed(() => {
    const parts = this.notificationFeatures
      .map((feature) => ({ feature, count: this.notifications.count(feature.key)() ?? 0 }))
      .filter(({ count }) => count > 0)
      .map(({ feature, count }) => feature.describe(count));
    return parts.length > 0 ? `Otvori meni, ${parts.join(', ')}` : 'Otvori meni';
  });

  protected readonly drawerOpen = signal(false);
  protected readonly productsExpanded = signal(isProductsRoute(this.router.url));
  protected readonly activeProductsSubItem = signal(computeActiveProductsSubItem(this.router.url));
  protected readonly isDesktop = signal(window.innerWidth >= DESKTOP_BREAKPOINT);
  protected readonly onProductsListPage = signal(isProductsListRoute(this.router.url));

  private previousOverflow = '';
  private previousPaddingRight = '';

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        this.activeProductsSubItem.set(computeActiveProductsSubItem(event.urlAfterRedirects));
        this.onProductsListPage.set(isProductsListRoute(event.urlAfterRedirects));
        if (isProductsRoute(event.urlAfterRedirects)) {
          this.productsExpanded.set(true);
        }
        this.notifications.refresh();
      });

    this.notifications.start(this.notificationFeatures);
    inject(DestroyRef).onDestroy(() => this.notifications.stop());
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.drawerOpen()) {
      this.closeDrawer();
    }
  }

  @HostListener('window:resize')
  protected onResize(): void {
    const desktop = window.innerWidth >= DESKTOP_BREAKPOINT;
    this.isDesktop.set(desktop);
    if (desktop && this.drawerOpen()) {
      this.closeDrawer();
    }
  }

  protected onKeydownTrap(event: KeyboardEvent): void {
    if (event.key !== 'Tab' || !this.drawerOpen()) {
      return;
    }

    const focusables = this.sidebarRootRef.nativeElement.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled])',
    );
    if (focusables.length === 0) {
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const activeEl = document.activeElement;

    if (event.shiftKey && activeEl === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && activeEl === last) {
      event.preventDefault();
      first.focus();
    }
  }

  protected toggleDrawer(): void {
    if (this.drawerOpen()) {
      this.closeDrawer();
    } else {
      this.openDrawer();
    }
  }

  protected toggleProducts(): void {
    this.productsExpanded.update((v) => !v);
  }

  protected onSearchSubmit(event: Event, input: HTMLInputElement): void {
    event.preventDefault();
    const q = input.value.trim();
    this.router.navigate(['/admin/proizvodi'], q ? { queryParams: { q } } : {});
  }

  protected onLogout(): void {
    this.notifications.stop();
    this.auth.logout().subscribe({
      next: () => this.router.navigateByUrl('/admin/prijava'),
      error: () => this.router.navigateByUrl('/admin/prijava'),
    });
  }

  protected closeDrawer(): void {
    if (!this.drawerOpen()) {
      return;
    }
    this.drawerOpen.set(false);
    this.unlockScroll();
    this.burgerBtnRef?.nativeElement.focus();
  }

  private openDrawer(): void {
    this.drawerOpen.set(true);
    this.lockScroll();
    setTimeout(() => this.closeBtnRef?.nativeElement.focus());
  }

  private lockScroll(): void {
    const scrollBarWidth = window.innerWidth - document.documentElement.clientWidth;
    this.previousOverflow = document.documentElement.style.overflow;
    this.previousPaddingRight = document.documentElement.style.paddingRight;
    document.documentElement.style.overflow = 'hidden';
    if (scrollBarWidth > 0) {
      document.documentElement.style.paddingRight = `${scrollBarWidth}px`;
    }
  }

  private unlockScroll(): void {
    document.documentElement.style.overflow = this.previousOverflow;
    document.documentElement.style.paddingRight = this.previousPaddingRight;
  }
}
