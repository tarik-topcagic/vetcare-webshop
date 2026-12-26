import { Component, ViewChild, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouteConfigLoadStart, RouteConfigLoadEnd } from '@angular/router';
import { RouterOutlet } from '@angular/router';
import { HeaderComponent } from '../header/header';
import { CategoryNavComponent } from '../category-nav/category-nav';
import { MobileDrawerComponent } from '../mobile-drawer/mobile-drawer';
import { FooterComponent } from '../footer/footer';
import { CartToastComponent } from '../../shared/components/cart-toast/cart-toast';
import { CartDrawerService } from '../../core/services/cart-drawer.service';
import { CartDrawerComponent } from '../../features/cart/cart-drawer/cart-drawer';
import { DrawerSwipesComponent } from '../drawer-swipes/drawer-swipes';

@Component({
  selector: 'app-public-layout',
  imports: [RouterOutlet, HeaderComponent, CategoryNavComponent, MobileDrawerComponent, FooterComponent, CartToastComponent, CartDrawerComponent, DrawerSwipesComponent],
  templateUrl: './public-layout.html',
  styleUrl: './public-layout.scss',
})
export class PublicLayoutComponent {
  @ViewChild(HeaderComponent) private headerRef!: HeaderComponent;

  private readonly router = inject(Router);
  protected readonly cartDrawer = inject(CartDrawerService);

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

    effect(() => {
      if (!this.cartDrawer.isOpen()) return;
      untracked(() => {
        this.mobileMenuOpen.set(false);
        this.mobileSearchOpen.set(false);
      });
    });
  }

  protected onMenuToggle(): void {
    if (this.mobileMenuOpen()) {
      this.mobileMenuOpen.set(false);
    } else {
      this.openMenu();
    }
  }

  protected openMenu(): void {
    this.mobileMenuOpen.set(true);
    this.mobileSearchOpen.set(false);
    this.cartDrawer.close();
  }

  protected onSearchToggle(): void {
    const next = !this.mobileSearchOpen();
    this.mobileSearchOpen.set(next);
    if (next) {
      this.mobileMenuOpen.set(false);
    }
  }

  protected onCartClosed(): void {
    this.cartDrawer.close();
    this.headerRef.focusCart();
  }

  protected onDrawerClosed(): void {
    this.mobileMenuOpen.set(false);
    this.headerRef.focusBurger();
  }
}
