import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
  afterNextRender,
  computed,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { CartDrawerService } from '../../../core/services/cart-drawer.service';
import { DeliveryNoteComponent } from '../../../shared/components/delivery-note/delivery-note';
import { RxCartNoticeComponent } from '../../../shared/components/rx-badge/rx-cart-notice';
import { trapTabKey } from '../../../shared/utils/focus-trap';
import { formatPrice } from '../../../shared/utils/format-price';
import { pluralBs } from '../../../shared/utils/plural-bs';
import { ScrollLockService } from '../../../shared/utils/scroll-lock';
import { CartLineComponent, CartLineView } from '../cart-line/cart-line';
import { CartEmptyComponent } from './cart-empty/cart-empty';
import { CartSkeletonComponent } from './cart-skeleton/cart-skeleton';
import { CartReview } from '../cart-review';
import { FreeDeliveryBarComponent } from '../free-delivery-bar/free-delivery-bar';

const MAX_SKELETON_ROWS = 4;

@Component({
  selector: 'app-cart-drawer',
  imports: [RouterLink, CartLineComponent, CartEmptyComponent, CartSkeletonComponent, RxCartNoticeComponent, FreeDeliveryBarComponent, DeliveryNoteComponent],
  providers: [CartReview],
  templateUrl: './cart-drawer.html',
  styleUrl: './cart-drawer.scss',
})
export class CartDrawerComponent implements OnChanges, OnDestroy {
  @Input() open = false;
  @Output() closed = new EventEmitter<void>();

  @ViewChild('root', { static: true }) private rootRef!: ElementRef<HTMLDivElement>;
  @ViewChild('closeBtn', { static: true }) private closeBtnRef!: ElementRef<HTMLButtonElement>;

  private readonly review = inject(CartReview);
  private readonly drawer = inject(CartDrawerService);
  private readonly scrollLock = inject(ScrollLockService);
  private readonly injector = inject(Injector);

  protected readonly formatPrice = formatPrice;
  protected readonly shown = signal(false);
  protected readonly announcement = signal('');

  protected readonly lines = this.review.lines;
  protected readonly loading = this.review.loading;
  protected readonly checkFailed = this.review.checkFailed;
  protected readonly total = this.review.total;
  protected readonly blockedCount = this.review.blockedCount;
  protected readonly canContinue = this.review.canContinue;
  protected readonly hasPrescription = this.review.hasPrescription;
  protected readonly barTotal = computed(() => (this.loading() || this.checkFailed() ? null : this.total()));

  protected readonly countLabel = computed(() => {
    const n = this.lines().length;
    return `${n} ${pluralBs(n, 'proizvod', 'proizvoda', 'proizvoda')}`;
  });
  protected readonly skeletonRows = computed(() =>
    Math.min(Math.max(this.lines().length, 1), MAX_SKELETON_ROWS),
  );

  private rendered = false;
  private frame = 0;

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['open']) return;
    cancelAnimationFrame(this.frame);
    if (this.open) {
      this.scrollLock.lock(this);
      this.review.refresh();
      if (this.rendered) {
        this.show();
      } else {
        this.frame = requestAnimationFrame(() => {
          this.frame = requestAnimationFrame(() => this.show());
        });
      }
    } else {
      this.shown.set(false);
      this.scrollLock.unlock(this);
    }
    this.rendered = true;
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
    this.scrollLock.unlock(this);
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.open) this.closed.emit();
  }

  protected dismiss(): void {
    this.closed.emit();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (this.open) trapTabKey(event, this.rootRef.nativeElement);
  }

  protected onPanelClick(event: MouseEvent): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const target = event.target as Element | null;
    if (target?.closest('a[href]')) this.drawer.close();
  }

  protected setQuantity(line: CartLineView, quantity: number): void {
    this.review.setQuantity(line.item.productId, quantity);
    this.announcement.set(`Količina za „${line.item.name}“: ${quantity}`);
  }

  protected remove(line: CartLineView, index: number): void {
    this.review.remove(line.item.productId);
    this.announcement.set(`Proizvod „${line.item.name}“ je uklonjen iz korpe.`);
    afterNextRender(
      () => {
        const buttons = this.rootRef.nativeElement.querySelectorAll<HTMLButtonElement>('.lines .remove-btn');
        const next = buttons[Math.min(index, buttons.length - 1)];
        (next ?? this.closeBtnRef.nativeElement).focus();
      },
      { injector: this.injector },
    );
  }

  private show(): void {
    this.shown.set(true);
    afterNextRender(() => this.closeBtnRef.nativeElement.focus(), { injector: this.injector });
  }
}
