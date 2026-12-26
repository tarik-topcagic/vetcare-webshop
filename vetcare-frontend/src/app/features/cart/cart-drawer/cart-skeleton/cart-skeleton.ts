import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-cart-skeleton',
  templateUrl: './cart-skeleton.html',
  styleUrl: './cart-skeleton.scss',
  host: { 'aria-hidden': 'true', '[class.total]': "kind === 'total'" },
})
export class CartSkeletonComponent {
  @Input() kind: 'lines' | 'total' = 'lines';
  @Input() set rows(value: number) {
    this.rowList = Array.from({ length: value });
  }

  protected rowList: unknown[] = [];
}
