import { Component, ElementRef, HostListener, ViewChild, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AdminAuthService } from '../../core/admin-auth.service';

const DESKTOP_BREAKPOINT = 920;

@Component({
  selector: 'app-admin-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './admin-layout.html',
  styleUrl: './admin-layout.scss',
})
export class AdminLayoutComponent {
  @ViewChild('sidebarRoot', { static: true }) private sidebarRootRef!: ElementRef<HTMLElement>;
  @ViewChild('burgerBtn') private burgerBtnRef!: ElementRef<HTMLButtonElement>;
  @ViewChild('closeBtn') private closeBtnRef?: ElementRef<HTMLButtonElement>;

  private readonly auth = inject(AdminAuthService);
  private readonly router = inject(Router);

  protected readonly drawerOpen = signal(false);
  protected readonly productsExpanded = signal(this.router.url.startsWith('/admin/proizvodi'));
  protected readonly isDesktop = signal(window.innerWidth >= DESKTOP_BREAKPOINT);

  private previousOverflow = '';
  private previousPaddingRight = '';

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
