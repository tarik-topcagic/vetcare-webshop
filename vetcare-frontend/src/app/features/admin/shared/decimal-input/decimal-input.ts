import { Directive, ElementRef, HostListener, inject } from '@angular/core';

const MAX_INT_DIGITS = 6;
const MAX_FRAC_DIGITS = 2;

function sanitizeChars(raw: string): string {
  let result = '';
  let seenSep = false;
  for (const ch of raw) {
    if (ch >= '0' && ch <= '9') {
      result += ch;
    } else if ((ch === ',' || ch === '.') && !seenSep) {
      result += ',';
      seenSep = true;
    }
  }
  return result;
}

function withinLimits(value: string): boolean {
  const [intPart, fracPart] = value.split(',');
  if (intPart.length > MAX_INT_DIGITS) return false;
  if (fracPart != null && fracPart.length > MAX_FRAC_DIGITS) return false;
  return true;
}

function clampToLimits(value: string): string {
  const [intPart, fracPart] = value.split(',');
  const clampedInt = intPart.slice(0, MAX_INT_DIGITS);
  if (fracPart == null) return clampedInt;
  return `${clampedInt},${fracPart.slice(0, MAX_FRAC_DIGITS)}`;
}

@Directive({
  selector: 'input[appDecimalInput]',
})
export class DecimalInputDirective {
  private readonly elementRef = inject(ElementRef<HTMLInputElement>);

  private get el(): HTMLInputElement {
    return this.elementRef.nativeElement;
  }

  @HostListener('beforeinput', ['$event'])
  protected onBeforeInput(event: InputEvent): void {
    const type = event.inputType;
    if (type.startsWith('delete') || type === 'historyUndo' || type === 'historyRedo') {
      return;
    }

    event.preventDefault();

    const isPasteOrDrop = type === 'insertFromPaste' || type === 'insertFromDrop';
    const insertedRaw = event.data ?? '';
    if (!insertedRaw && !isPasteOrDrop) {
      return;
    }

    this.applyInsertion(insertedRaw, isPasteOrDrop);
  }

  @HostListener('paste', ['$event'])
  protected onPaste(event: ClipboardEvent): void {
    event.preventDefault();
    const text = event.clipboardData?.getData('text') ?? '';
    this.applyInsertion(text, true);
  }

  @HostListener('drop', ['$event'])
  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    const text = event.dataTransfer?.getData('text') ?? '';
    this.applyInsertion(text, true);
  }

  @HostListener('input')
  protected onInput(): void {
    const current = this.el.value;
    const cleaned = sanitizeChars(current);
    if (cleaned === current && withinLimits(cleaned)) {
      return;
    }

    const caretHint = Math.min(this.el.selectionStart ?? current.length, current.length);
    const prefixClean = sanitizeChars(current.slice(0, caretHint));
    const finalValue = withinLimits(cleaned) ? cleaned : clampToLimits(cleaned);
    const caret = Math.min(prefixClean.length, finalValue.length);

    this.setValue(finalValue, caret);
  }

  @HostListener('blur')
  protected onBlur(): void {
    const raw = this.el.value.trim();
    if (!raw) return;
    const value = Number(raw.replace(',', '.'));
    if (!Number.isFinite(value)) return;
    this.setValue(value.toFixed(2).replace('.', ','), null, true);
  }

  private applyInsertion(rawInsert: string, clamp = false): void {
    const current = this.el.value;
    const selStart = this.el.selectionStart ?? current.length;
    const selEnd = this.el.selectionEnd ?? current.length;

    const before = current.slice(0, selStart);
    const after = current.slice(selEnd);
    const naiveCandidate = before + rawInsert + after;

    let cleanedCandidate = sanitizeChars(naiveCandidate);
    if (!withinLimits(cleanedCandidate)) {
      if (!clamp) return;
      cleanedCandidate = clampToLimits(cleanedCandidate);
    }

    const caretNaive = sanitizeChars(before + rawInsert).length;
    const caret = Math.min(caretNaive, cleanedCandidate.length);
    this.setValue(cleanedCandidate, caret);
  }

  private setValue(value: string, caret: number | null, dispatchChange = true): void {
    this.el.value = value;
    if (caret != null) {
      this.el.setSelectionRange(caret, caret);
    }
    if (dispatchChange) {
      this.el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
}
