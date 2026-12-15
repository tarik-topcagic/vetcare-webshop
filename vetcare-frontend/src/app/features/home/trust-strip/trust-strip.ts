import { Component, inject } from '@angular/core';
import { TrustBadgeComponent, TrustBadgeIcon } from '../trust-badge/trust-badge';
import { SaleVisibilityService } from '../../../core/services/sale-visibility.service';

interface TrustBadgeData {
  icon: TrustBadgeIcon;
  title: string;
  subtitle: string;
}

const BADGES: TrustBadgeData[] = [
  { icon: 'shield', title: 'Bira veterinarski tim', subtitle: 'Provjeren asortiman' },
  { icon: 'pin', title: 'Preuzimanje ili dogovor', subtitle: 'Bez obaveznog kartičnog plaćanja' },
  { icon: 'phone', title: 'Savjet uz narudžbu', subtitle: 'Zovemo da potvrdimo detalje' },
];

@Component({
  selector: 'app-trust-strip',
  imports: [TrustBadgeComponent],
  templateUrl: './trust-strip.html',
  styleUrl: './trust-strip.scss',
})
export class TrustStripComponent {
  protected readonly badges = BADGES;
  protected readonly saleVisibility = inject(SaleVisibilityService);
}
