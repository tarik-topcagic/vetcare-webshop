import { Component, Input } from '@angular/core';

export type DiscountBadgeSize = 'sm' | 'md' | 'lg';

@Component({
  selector: 'app-discount-badge',
  imports: [],
  templateUrl: './discount-badge.html',
  styleUrl: './discount-badge.scss',
})
export class DiscountBadgeComponent {
  @Input({ required: true }) percent!: number;
  @Input() size: DiscountBadgeSize = 'md';
  @Input() inline = false;

  protected get label(): string {
    return `Popust ${this.percent} posto`;
  }
}
