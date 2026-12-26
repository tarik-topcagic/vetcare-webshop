import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ScrollLockService {
  private readonly owners = new Set<object>();
  private previousOverflow = '';
  private previousPaddingRight = '';

  lock(owner: object): void {
    if (this.owners.has(owner)) return;
    if (this.owners.size === 0) {
      const root = document.documentElement;
      const scrollBarWidth = window.innerWidth - root.clientWidth;
      this.previousOverflow = root.style.overflow;
      this.previousPaddingRight = root.style.paddingRight;
      root.style.overflow = 'hidden';
      if (scrollBarWidth > 0) {
        root.style.paddingRight = `${scrollBarWidth}px`;
      }
    }
    this.owners.add(owner);
  }

  unlock(owner: object): void {
    if (!this.owners.delete(owner) || this.owners.size > 0) return;
    const root = document.documentElement;
    root.style.overflow = this.previousOverflow;
    root.style.paddingRight = this.previousPaddingRight;
  }
}
