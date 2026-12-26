import { Component, DestroyRef, EventEmitter, Input, Output, inject } from '@angular/core';
import { CartDrawerService } from '../../core/services/cart-drawer.service';
import { ScrollLockService } from '../../shared/utils/scroll-lock';
import { createSwipeDrawer } from '../../shared/utils/swipe-drawer';

const DESKTOP_BREAKPOINT = 997;

@Component({
  selector: 'app-drawer-swipes',
  template: '',
  host: { hidden: '' },
})
export class DrawerSwipesComponent {
  @Input() menuOpen = false;
  @Output() menuOpened = new EventEmitter<void>();
  @Output() menuClosed = new EventEmitter<void>();
  @Output() cartClosed = new EventEmitter<void>();

  constructor() {
    const cartDrawer = inject(CartDrawerService);
    const scrollLock = inject(ScrollLockService);

    const stopMenu = createSwipeDrawer(
      {
        side: 'left',
        enabled: () => window.innerWidth < DESKTOP_BREAKPOINT,
        isOpen: () => this.menuOpen,
        canOpen: () => !cartDrawer.isOpen(),
        root: () => document.getElementById('mobile-drawer'),
        open: () => this.menuOpened.emit(),
        close: () => this.menuClosed.emit(),
      },
      scrollLock,
    );
    const stopCart = createSwipeDrawer(
      {
        side: 'right',
        enabled: () => cartDrawer.available(),
        isOpen: () => cartDrawer.isOpen(),
        canOpen: () => !this.menuOpen,
        root: () => document.getElementById('cart-drawer'),
        open: () => cartDrawer.open(),
        close: () => this.cartClosed.emit(),
        onEdgeTouch: () => cartDrawer.prepare(),
        ignore: '.qty',
      },
      scrollLock,
    );

    inject(DestroyRef).onDestroy(() => {
      stopMenu();
      stopCart();
    });
  }
}
