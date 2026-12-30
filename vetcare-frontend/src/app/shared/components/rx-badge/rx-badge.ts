import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-rx-badge',
  template: 'Izdaje se na recept',
  styleUrl: './rx-badge.scss',
  host: { '[class.overlay]': "variant === 'overlay'", '[class.compact]': "variant === 'compact'" },
})
export class RxBadgeComponent {
  @Input() variant: 'inline' | 'compact' | 'overlay' = 'inline';
}
