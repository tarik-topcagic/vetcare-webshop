import { Component, ElementRef, HostListener, ViewChild, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProductListItem } from '../../../core/models/product';
import { ProductService } from '../../../core/services/product.service';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll/reveal-on-scroll';
import { DiscountBadgeComponent } from '../../../shared/components/discount-badge/discount-badge';
import { AddToCartButtonComponent } from '../../../shared/components/add-to-cart-button/add-to-cart-button';
import { RxBadgeComponent } from '../../../shared/components/rx-badge/rx-badge';
import { SaleVisibilityService } from '../../../core/services/sale-visibility.service';
import { formatPrice } from '../../../shared/utils/format-price';

const FETCH_SIZE = 24;
const MAX_ITEMS = 12;

@Component({
  selector: 'app-sale-section',
  imports: [RouterLink, RevealOnScrollDirective, DiscountBadgeComponent, AddToCartButtonComponent, RxBadgeComponent],
  templateUrl: './sale-section.html',
  styleUrl: './sale-section.scss',
})
export class SaleSectionComponent {
  @ViewChild('rail') private readonly railRef?: ElementRef<HTMLUListElement>;

  private readonly productService = inject(ProductService);
  private readonly saleVisibility = inject(SaleVisibilityService);

  protected readonly items = signal<ProductListItem[]>([]);
  protected readonly canScrollLeft = signal(false);
  protected readonly canScrollRight = signal(false);

  protected readonly formatPrice = formatPrice;

  constructor() {
    this.productService
      .getProducts({ onSale: true, sort: 'discount-desc', pageSize: FETCH_SIZE })
      .subscribe({
        next: (res) => {
          const available = res.items
            .filter((p) => p.stockStatus !== 'Nedostupno')
            .slice(0, MAX_ITEMS);
          this.items.set(available);
          this.saleVisibility.setHasVisibleSales(available.length > 0);
          requestAnimationFrame(() => this.updateScrollState());
        },
        error: () => {
        },
      });
  }

  protected onRailScroll(): void {
    this.updateScrollState();
  }

  @HostListener('window:resize')
  protected onWindowResize(): void {
    requestAnimationFrame(() => this.updateScrollState());
  }

  protected scrollByCards(direction: 1 | -1): void {
    const el = this.railRef?.nativeElement;
    if (!el) return;
    const card = el.querySelector('li');
    const amount = card ? card.getBoundingClientRect().width + 14 : el.clientWidth * 0.8;
    el.scrollBy({ left: direction * amount, behavior: 'smooth' });
  }

  private updateScrollState(): void {
    const el = this.railRef?.nativeElement;
    if (!el) return;
    this.canScrollLeft.set(el.scrollLeft > 4);
    this.canScrollRight.set(el.scrollWidth - el.clientWidth - el.scrollLeft > 4);
  }
}
