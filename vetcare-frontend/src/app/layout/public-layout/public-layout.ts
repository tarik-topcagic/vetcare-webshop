import { Component, ViewChild, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouteConfigLoadStart, RouteConfigLoadEnd } from '@angular/router';
import { RouterOutlet } from '@angular/router';
import { HeaderComponent } from '../header/header';
import { CategoryNavComponent } from '../category-nav/category-nav';
import { MobileDrawerComponent } from '../mobile-drawer/mobile-drawer';
import { FooterComponent } from '../footer/footer';

@Component({
  selector: 'app-public-layout',
  imports: [RouterOutlet, HeaderComponent, CategoryNavComponent, MobileDrawerComponent, FooterComponent],
  templateUrl: './public-layout.html',
  styleUrl: './public-layout.scss',
})
export class PublicLayoutComponent {
  @ViewChild(HeaderComponent) private headerRef!: HeaderComponent;

  private readonly router = inject(Router);

  protected readonly mobileMenuOpen = signal(false);
  protected readonly mobileSearchOpen = signal(false);
  protected readonly lazyRouteLoading = signal(false);

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof RouteConfigLoadStart) {
        this.lazyRouteLoading.set(true);
      } else if (event instanceof RouteConfigLoadEnd) {
        this.lazyRouteLoading.set(false);
      }
    });
  }

  protected onMenuToggle(): void {
    const next = !this.mobileMenuOpen();
    this.mobileMenuOpen.set(next);
    if (next) {
      this.mobileSearchOpen.set(false);
    }
  }

  protected onSearchToggle(): void {
    const next = !this.mobileSearchOpen();
    this.mobileSearchOpen.set(next);
    if (next) {
      this.mobileMenuOpen.set(false);
    }
  }

  protected onDrawerClosed(): void {
    this.mobileMenuOpen.set(false);
    this.headerRef.focusBurger();
  }
}
