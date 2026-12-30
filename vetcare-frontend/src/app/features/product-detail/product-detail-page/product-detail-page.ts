import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, Input, computed, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { ProductDetail, RelatedProduct } from '../../../core/models/product';
import { CartService } from '../../../core/services/cart.service';
import { ProductService } from '../../../core/services/product.service';
import { DescriptionComponent } from '../../../shared/components/description/description';
import { ProductCardComponent } from '../../../shared/components/product-card/product-card';
import { DiscountBadgeComponent } from '../../../shared/components/discount-badge/discount-badge';
import { QuantityStepperComponent } from '../../../shared/components/quantity-stepper/quantity-stepper';
import { RxBadgeComponent } from '../../../shared/components/rx-badge/rx-badge';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll/reveal-on-scroll';
import { CONTACT_PHONE_DISPLAY, CONTACT_PHONE_HREF } from '../../../shared/data/contact';
import { formatDateBs } from '../../../shared/utils/format-date-bs';
import { formatPrice } from '../../../shared/utils/format-price';

const ORIGIN = typeof window !== 'undefined' ? window.location.origin : '';

@Component({
  selector: 'app-product-detail-page',
  imports: [RouterLink, ProductCardComponent, DiscountBadgeComponent, DescriptionComponent, RevealOnScrollDirective, QuantityStepperComponent, RxBadgeComponent],
  templateUrl: './product-detail-page.html',
  styleUrl: './product-detail-page.scss',
})
export class ProductDetailPageComponent {
  private readonly productService = inject(ProductService);
  private readonly cartService = inject(CartService);
  private readonly titleService = inject(Title);
  private readonly document = inject(DOCUMENT);
  private structuredDataScript: HTMLScriptElement | null = null;
  private canonicalLink: HTMLLinkElement | null = null;
  private firstImage: HTMLImageElement | null = null;

  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly product = signal<ProductDetail | null>(null);
  protected readonly related = signal<RelatedProduct[]>([]);
  protected readonly relatedLoading = signal(true);
  protected readonly selectedImageIndex = signal(0);
  protected readonly quantity = signal(1);
  private readonly categoryContext = signal<string | null>(null);

  protected readonly relatedSkeletonRows = Array.from({ length: 4 });

  private readonly mobileQuery = window.matchMedia('(max-width: 599px)');
  protected readonly isMobile = signal(this.mobileQuery.matches);

  protected readonly phoneDisplay = CONTACT_PHONE_DISPLAY;
  protected readonly phoneHref = CONTACT_PHONE_HREF;
  protected readonly formatPrice = formatPrice;

  constructor() {
    const onChange = (event: MediaQueryListEvent) => this.isMobile.set(event.matches);
    this.mobileQuery.addEventListener('change', onChange);
    inject(DestroyRef).onDestroy(() => {
      this.mobileQuery.removeEventListener('change', onChange);
      this.removeStructuredData();
    });
  }

  protected readonly sortedVariants = computed(() => {
    const p = this.product();
    if (!p) return [];
    return [...p.variants].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  });

  protected readonly breadcrumbCategory = computed(() => {
    const p = this.product();
    if (!p || p.categories.length === 0) return null;
    const context = this.categoryContext();
    return p.categories.find((c) => c.slug === context) ?? p.categories[0];
  });

  protected readonly isUnavailable = computed(() => this.product()?.stockStatus === 'Nedostupno');

  protected readonly canAddToCart = computed(() => {
    const p = this.product();
    return !!p && !p.priceOnRequest && p.stockStatus !== 'Nedostupno';
  });

  protected readonly savingsLabel = computed(() => {
    const p = this.product();
    if (!p || p.savings == null || p.discountPercent == null) return null;
    return `Ušteda: ${formatPrice(p.savings)} (-${p.discountPercent}%)`;
  });

  protected readonly deadlineLabel = computed(() => {
    const p = this.product();
    if (!p || p.oldPrice == null || !p.saleEndsOn) return null;
    return `Akcija traje do ${formatDateBs(p.saleEndsOn)}`;
  });

  protected readonly urgencyLabel = computed(() => {
    const p = this.product();
    if (!p || p.oldPrice == null || p.saleDaysLeft == null || p.saleDaysLeft > 3) return null;
    if (p.saleDaysLeft === 0) return 'Akcija završava danas';
    if (p.saleDaysLeft === 1) return 'Još 1 dan';
    return `Još ${p.saleDaysLeft} dana`;
  });

  @Input({ required: true })
  set slug(value: string) {
    this.loadProduct(value);
  }

  @Input()
  set category(value: string | undefined) {
    this.categoryContext.set(value ?? null);
  }

  protected selectImage(index: number): void {
    this.selectedImageIndex.set(index);
  }

  protected onAddToCart(source: Element): void {
    const p = this.product();
    if (!p || !this.canAddToCart() || p.price == null) return;
    const outcome = this.cartService.add({
      productId: p.id,
      name: p.name,
      slug: p.slug,
      price: p.price,
      oldPrice: p.oldPrice,
      packageSize: p.packageSize,
      imageUrl: p.imageUrls[0] ?? null,
      requiresPrescription: p.requiresPrescription === true,
    }, this.quantity(), source);
    if (outcome !== 'cart-full') this.quantity.set(1);
  }

  private loadProduct(slug: string): void {
    window.scrollTo(0, 0);
    this.loading.set(true);
    this.notFound.set(false);
    this.selectedImageIndex.set(0);
    this.quantity.set(1);
    this.product.set(null);
    this.related.set([]);
    this.relatedLoading.set(true);

    this.removeStructuredData();
    this.firstImage = null;

    this.productService.getProduct(slug).subscribe({
      next: (p) => {
        this.product.set(p);
        this.loading.set(false);
        this.titleService.setTitle(`${p.name} – Vetcare`);
        this.setStructuredData(p);
        this.preloadFirstImage(p);
      },
      error: () => {
        this.loading.set(false);
        this.notFound.set(true);
      },
    });

    this.productService.getRelated(slug).subscribe({
      next: (r) => {
        this.related.set(r);
        this.relatedLoading.set(false);
      },
      error: () => {
        this.relatedLoading.set(false);
      },
    });
  }

  private preloadFirstImage(p: ProductDetail): void {
    if (p.imageUrls.length < 2) return;
    const image = new Image();
    image.decoding = 'async';
    image.src = p.imageUrls[0];
    this.firstImage = image;
  }

  private availabilitySchema(status: string): string {
    if (status === 'Dostupno') return 'https://schema.org/InStock';
    if (status === 'Ograničene zalihe') return 'https://schema.org/LimitedAvailability';
    return 'https://schema.org/OutOfStock';
  }

  private setStructuredData(p: ProductDetail): void {
    const data: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: p.name,
      description: p.description,
      sku: String(p.id),
    };

    if (p.imageUrls.length > 0) {
      data['image'] = p.imageUrls.map((url) => `${ORIGIN}${url}`);
    }

    if (p.brand) {
      data['brand'] = { '@type': 'Brand', name: p.brand };
    }

    if (!p.priceOnRequest && p.price != null) {
      const offer: Record<string, unknown> = {
        '@type': 'Offer',
        priceCurrency: 'BAM',
        price: p.price.toFixed(2),
        availability: this.availabilitySchema(p.stockStatus),
        url: `${ORIGIN}/proizvodi/${p.slug}`,
      };
      if (p.oldPrice != null && p.saleEndsOn) {
        offer['priceValidUntil'] = p.saleEndsOn;
      }
      data['offers'] = offer;
    }

    const script = this.document.createElement('script');
    script.type = 'application/ld+json';
    script.text = JSON.stringify(data);
    this.document.head.appendChild(script);
    this.structuredDataScript = script;

    const link = this.document.createElement('link');
    link.rel = 'canonical';
    link.href = `${ORIGIN}/proizvodi/${p.slug}`;
    this.document.head.appendChild(link);
    this.canonicalLink = link;
  }

  private removeStructuredData(): void {
    this.structuredDataScript?.remove();
    this.structuredDataScript = null;
    this.canonicalLink?.remove();
    this.canonicalLink = null;
  }
}
