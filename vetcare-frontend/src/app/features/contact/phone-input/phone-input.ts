import { Directive, ElementRef, HostListener, inject } from '@angular/core';
import { filterPhone } from '../contact-form.model';

@Directive({
  selector: 'input[appPhoneInput]',
})
export class PhoneInputDirective {
  private readonly el: HTMLInputElement = inject(ElementRef).nativeElement;

  @HostListener('beforeinput', ['$event'])
  protected onBeforeInput(event: InputEvent): void {
    const type = event.inputType;
    if (event.isComposing || type === 'insertCompositionText') return;
    if (type !== 'insertText' && type !== 'insertReplacementText' && type !== 'insertFromPaste') return;

    const data = event.data ?? event.dataTransfer?.getData('text/plain') ?? null;
    if (data === null) return;

    const allowed = filterPhone(data);
    if (allowed === data) return;

    event.preventDefault();
    this.insert(allowed.trim());
  }

  @HostListener('input', ['$event'])
  protected onInput(event: Event): void {
    if ((event as InputEvent).isComposing) return;
    this.clean();
  }

  @HostListener('compositionend')
  protected onCompositionEnd(): void {
    this.clean();
  }

  private clean(): void {
    const value = this.el.value;
    const filtered = filterPhone(value);
    if (filtered === value) return;

    const cleaned = filtered.trim();
    const lead = filtered.length - filtered.trimStart().length;
    const prefix = filterPhone(value.slice(0, this.el.selectionStart ?? value.length)).length;
    const caret = Math.min(Math.max(prefix - lead, 0), cleaned.length);

    this.el.value = cleaned;
    this.el.setSelectionRange(caret, caret);
    this.el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  private insert(text: string): void {
    const value = this.el.value;
    const start = this.el.selectionStart ?? value.length;
    const end = this.el.selectionEnd ?? start;
    const max = this.el.maxLength > 0 ? this.el.maxLength : Number.POSITIVE_INFINITY;
    const piece = text.slice(0, Math.max(0, max - (value.length - (end - start))));
    if (!piece) return;

    this.el.setRangeText(piece, start, end, 'end');
    this.el.dispatchEvent(new Event('input', { bubbles: true }));
  }
}
