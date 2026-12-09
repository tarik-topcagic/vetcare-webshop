import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  Output,
  ViewChild,
  inject,
  signal,
} from '@angular/core';

export interface AdminSelectOption {
  value: string;
  label: string;
  dotClass?: string;
}

let nextAdminSelectId = 0;

@Component({
  selector: 'app-admin-select',
  templateUrl: './admin-select.html',
  styleUrl: './admin-select.scss',
})
export class AdminSelectComponent {
  @Input({ required: true }) options: AdminSelectOption[] = [];
  @Input({ required: true }) value!: string;
  @Input() labelledBy?: string;
  @Input() ariaLabel?: string;
  @Input() disabled = false;

  @Output() readonly valueChange = new EventEmitter<string>();

  @ViewChild('trigger') private readonly triggerRef?: ElementRef<HTMLButtonElement>;
  @ViewChild('listbox') private readonly listboxRef?: ElementRef<HTMLUListElement>;

  private readonly elementRef = inject(ElementRef<HTMLElement>);

  protected readonly uid = `app-admin-select-${nextAdminSelectId++}`;
  protected readonly open = signal(false);
  protected readonly activeIndex = signal(-1);
  protected readonly openUpward = signal(false);
  protected readonly panelStyle = signal<Record<string, string>>({});

  protected get selectedOption(): AdminSelectOption | undefined {
    return this.options.find((o) => o.value === this.value);
  }

  protected get triggerId(): string {
    return `${this.uid}-trigger`;
  }

  protected get listboxId(): string {
    return `${this.uid}-listbox`;
  }

  protected optionId(index: number): string {
    return `${this.uid}-option-${index}`;
  }

  protected get activeOptionId(): string | null {
    return this.activeIndex() >= 0 ? this.optionId(this.activeIndex()) : null;
  }

  protected get triggerLabelledBy(): string | null {
    return this.labelledBy ? `${this.labelledBy} ${this.triggerId}` : null;
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.elementRef.nativeElement.contains(event.target as Node)) {
      this.close(false);
    }
  }

  @HostListener('window:scroll')
  protected onWindowScroll(): void {
    if (this.open()) {
      this.close(false);
    }
  }

  @HostListener('window:resize')
  protected onWindowResize(): void {
    if (this.open()) {
      this.close(false);
    }
  }

  protected toggleOpen(): void {
    if (this.disabled) return;
    if (this.open()) {
      this.close(true);
    } else {
      this.openPanel();
    }
  }

  protected openPanel(): void {
    if (this.disabled) return;
    const selectedIndex = this.options.findIndex((o) => o.value === this.value);
    this.activeIndex.set(selectedIndex >= 0 ? selectedIndex : 0);
    this.computePosition();
    this.open.set(true);
    setTimeout(() => this.listboxRef?.nativeElement.focus());
  }

  protected close(refocusTrigger: boolean): void {
    this.open.set(false);
    if (refocusTrigger) {
      this.triggerRef?.nativeElement.focus();
    }
  }

  protected selectOption(opt: AdminSelectOption): void {
    if (opt.value !== this.value) {
      this.valueChange.emit(opt.value);
    }
    this.close(true);
  }

  protected onTriggerKeydown(event: KeyboardEvent): void {
    if (this.disabled) return;
    switch (event.key) {
      case 'Enter':
      case ' ':
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault();
        this.openPanel();
        break;
    }
  }

  protected onPanelKeydown(event: KeyboardEvent): void {
    const count = this.options.length;
    if (count === 0) return;

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.activeIndex.set((this.activeIndex() + 1 + count) % count);
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.activeIndex.set((this.activeIndex() - 1 + count) % count);
        break;
      case 'Home':
        event.preventDefault();
        this.activeIndex.set(0);
        break;
      case 'End':
        event.preventDefault();
        this.activeIndex.set(count - 1);
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (this.activeIndex() >= 0) {
          this.selectOption(this.options[this.activeIndex()]);
        }
        break;
      case 'Escape':
        event.preventDefault();
        this.close(true);
        break;
      case 'Tab':
        this.close(false);
        break;
    }
  }

  private computePosition(): void {
    const trigger = this.triggerRef?.nativeElement;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const estimatedHeight = Math.min(this.options.length * 40 + 12, 280);
    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;
    const upward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
    this.openUpward.set(upward);

    const style: Record<string, string> = {
      position: 'fixed',
      left: `${rect.left}px`,
      minWidth: `${rect.width}px`,
      maxWidth: '320px',
    };

    if (upward) {
      style['bottom'] = `${viewportHeight - rect.top + 6}px`;
      style['maxHeight'] = `${Math.max(140, spaceAbove - 16)}px`;
    } else {
      style['top'] = `${rect.bottom + 6}px`;
      style['maxHeight'] = `${Math.max(140, spaceBelow - 16)}px`;
    }

    this.panelStyle.set(style);
  }
}
