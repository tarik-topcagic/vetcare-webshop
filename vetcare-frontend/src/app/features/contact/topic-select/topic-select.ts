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

@Component({
  selector: 'app-topic-select',
  templateUrl: './topic-select.html',
  styleUrl: './topic-select.scss',
})
export class TopicSelectComponent {
  @Input({ required: true }) options: readonly string[] = [];
  @Input({ required: true }) value = '';
  @Input({ required: true }) inputId = '';
  @Input() labelledBy: string | null = null;
  @Input() describedBy: string | null = null;
  @Input() invalid = false;
  @Input() placeholder = '';

  @Output() readonly valueChange = new EventEmitter<string>();
  @Output() readonly touched = new EventEmitter<void>();

  @ViewChild('combo', { static: true }) private readonly comboRef!: ElementRef<HTMLElement>;

  private readonly elementRef = inject(ElementRef<HTMLElement>);

  protected readonly open = signal(false);
  protected readonly activeIndex = signal(-1);

  protected get listboxId(): string {
    return `${this.inputId}-listbox`;
  }

  protected optionId(index: number): string {
    return `${this.inputId}-option-${index}`;
  }

  protected get activeOptionId(): string | null {
    return this.open() && this.activeIndex() >= 0 ? this.optionId(this.activeIndex()) : null;
  }

  focus(): void {
    this.comboRef.nativeElement.focus();
  }

  @HostListener('document:pointerdown', ['$event'])
  protected onDocumentPointerDown(event: PointerEvent): void {
    if (this.open() && !this.elementRef.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }

  protected toggle(): void {
    if (this.open()) {
      this.open.set(false);
    } else {
      this.openList();
    }
  }

  protected onBlur(): void {
    this.open.set(false);
    this.touched.emit();
  }

  protected choose(index: number): void {
    const option = this.options[index];
    if (option !== undefined && option !== this.value) {
      this.valueChange.emit(option);
    }
    this.open.set(false);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const count = this.options.length;
    if (count === 0) return;

    if (!this.open()) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' ', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        this.openList();
        if (event.key === 'Home') this.activeIndex.set(0);
        if (event.key === 'End') this.activeIndex.set(count - 1);
      }
      return;
    }

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.activeIndex.set(Math.min(this.activeIndex() + 1, count - 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.activeIndex.set(Math.max(this.activeIndex() - 1, 0));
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
        this.choose(this.activeIndex());
        break;
      case 'Escape':
        event.preventDefault();
        this.open.set(false);
        break;
      case 'Tab':
        this.choose(this.activeIndex());
        break;
    }
  }

  private openList(): void {
    const selected = this.options.indexOf(this.value);
    this.activeIndex.set(selected >= 0 ? selected : 0);
    this.open.set(true);
  }
}
