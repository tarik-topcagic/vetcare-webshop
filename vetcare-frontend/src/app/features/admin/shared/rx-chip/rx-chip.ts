import { Component } from '@angular/core';

@Component({
  selector: 'app-rx-chip',
  template: 'Na recept',
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      align-self: flex-start;
      padding: 1px 8px;
      border: 1px solid var(--gold-500);
      border-radius: 999px;
      background: #fbf1dc;
      color: #8a5f0d;
      font-size: 11px;
      font-weight: 700;
      line-height: 1.35;
      white-space: nowrap;
    }
  `,
})
export class RxChipComponent {}
