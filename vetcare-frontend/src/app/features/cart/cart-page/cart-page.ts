import { Component, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RxCartNoticeComponent } from '../../../shared/components/rx-badge/rx-cart-notice';
import { ToastContainerComponent } from '../../../shared/components/toast/toast-container';
import { formatPrice } from '../../../shared/utils/format-price';
import { CartLineComponent, CartLineView } from '../cart-line/cart-line';
import { CartReview } from '../cart-review';
import { FlowCrumb, FlowShellComponent } from '../flow-shell/flow-shell';

@Component({
  selector: 'app-cart-page',
  imports: [RouterLink, ToastContainerComponent, FlowShellComponent, CartLineComponent, RxCartNoticeComponent],
  providers: [CartReview],
  templateUrl: './cart-page.html',
  styleUrl: './cart-page.scss',
})
export class CartPageComponent {
  private readonly review = inject(CartReview);

  @ViewChild('focusTitle') private readonly focusTitle?: ElementRef<HTMLElement>;

  protected readonly formatPrice = formatPrice;
  protected readonly crumbs: readonly FlowCrumb[] = [{ label: 'Početna', link: '/' }, { label: 'Korpa' }];

  protected readonly checkFailed = this.review.checkFailed;
  protected readonly announcement = signal('');

  protected readonly lines = this.review.lines;
  protected readonly blockedCount = this.review.blockedCount;
  protected readonly orderableCount = this.review.orderableCount;
  protected readonly total = this.review.total;
  protected readonly canContinue = this.review.canContinue;
  protected readonly hasPrescription = this.review.hasPrescription;

  constructor() {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    this.review.refresh();
  }

  protected setQuantity(line: CartLineView, quantity: number): void {
    this.review.setQuantity(line.item.productId, quantity);
  }

  protected remove(line: CartLineView): void {
    this.review.remove(line.item.productId);
    this.announcement.set(`Proizvod „${line.item.name}“ je uklonjen iz korpe.`);
    setTimeout(() => this.focusTitle?.nativeElement.focus());
  }
}
