import { Component, ElementRef, EventEmitter, HostListener, Input, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NAV_CATEGORY_LINKS, createNavState } from '../category-nav/nav-links';
import { trapTabKey } from '../../shared/utils/focus-trap';
import { ScrollLockService } from '../../shared/utils/scroll-lock';

const DESKTOP_BREAKPOINT = 997;

@Component({
  selector: 'app-mobile-drawer',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './mobile-drawer.html',
  styleUrl: './mobile-drawer.scss',
})
export class MobileDrawerComponent implements OnChanges, OnDestroy {
  @Input() open = false;
  @Output() closed = new EventEmitter<void>();

  @ViewChild('root', { static: true }) private rootRef!: ElementRef<HTMLDivElement>;
  @ViewChild('closeBtn') private closeBtnRef!: ElementRef<HTMLButtonElement>;

  protected readonly links = NAV_CATEGORY_LINKS;
  protected readonly nav = createNavState();
  protected skipTransition = false;

  private readonly scrollLock = inject(ScrollLockService);

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['open']) {
      return;
    }
    if (this.open) {
      this.scrollLock.lock(this);
      queueMicrotask(() => this.closeBtnRef?.nativeElement.focus());
    } else {
      this.scrollLock.unlock(this);
    }
  }

  ngOnDestroy(): void {
    this.scrollLock.unlock(this);
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.open) {
      this.closed.emit();
    }
  }

  protected onLinkClick(event: MouseEvent): void {
    this.nav.onLinkClick(event);
    this.closed.emit();
  }

  @HostListener('window:resize')
  protected onResize(): void {
    if (this.open && window.innerWidth >= DESKTOP_BREAKPOINT) {
      this.skipTransition = true;
      this.closed.emit();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        this.skipTransition = false;
      }));
    }
  }

  protected onKeydownTrap(event: KeyboardEvent): void {
    if (this.open) {
      trapTabKey(event, this.rootRef.nativeElement);
    }
  }
}
