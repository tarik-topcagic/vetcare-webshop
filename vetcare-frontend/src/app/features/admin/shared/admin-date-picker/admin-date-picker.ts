import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  Output,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

interface Ymd {
  y: number;
  m: number;
  d: number;
}

interface DayCell {
  ymd: Ymd;
  inCurrentMonth: boolean;
  disabled: boolean;
  isToday: boolean;
  isSelected: boolean;
}

const MOBILE_BREAKPOINT = 640;

const MONTH_NAMES = [
  'Januar', 'Februar', 'Mart', 'April', 'Maj', 'Juni',
  'Juli', 'Avgust', 'Septembar', 'Oktobar', 'Novembar', 'Decembar',
];

const WEEKDAY_LABELS = ['Po', 'Ut', 'Sr', 'Če', 'Pe', 'Su', 'Ne'];

let nextDatePickerId = 0;

function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

function daysInMonth(y: number, m: number): number {
  const lengths = [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return lengths[m - 1];
}

function isValidYmd(y: number, m: number, d: number): boolean {
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}

function parseIso(value: string): Ymd | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  return isValidYmd(y, m, d) ? { y, m, d } : null;
}

function parseTyped(raw: string): Ymd | null {
  const match = /^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4})$/.exec(raw.trim());
  if (!match) return null;
  const d = Number(match[1]);
  const m = Number(match[2]);
  const y = Number(match[3]);
  return isValidYmd(y, m, d) ? { y, m, d } : null;
}

function pad2(n: number): string {
  return n.toString().padStart(2, '0');
}

function toIso(ymd: Ymd): string {
  return `${ymd.y.toString().padStart(4, '0')}-${pad2(ymd.m)}-${pad2(ymd.d)}`;
}

function toDisplay(ymd: Ymd): string {
  return `${pad2(ymd.d)}.${pad2(ymd.m)}.${ymd.y.toString().padStart(4, '0')}`;
}

function compareYmd(a: Ymd, b: Ymd): number {
  return (a.y - b.y) || (a.m - b.m) || (a.d - b.d);
}

function todayYmd(): Ymd {
  const now = new Date();
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
}

function addDays(ymd: Ymd, n: number): Ymd {
  const dt = new Date(ymd.y, ymd.m - 1, ymd.d);
  dt.setDate(dt.getDate() + n);
  return { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() };
}

function addMonths(ymd: Ymd, n: number): Ymd {
  const total = ymd.y * 12 + (ymd.m - 1) + n;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  const d = Math.min(ymd.d, daysInMonth(y, m));
  return { y, m, d };
}

function startOfWeek(ymd: Ymd): Ymd {
  const dt = new Date(ymd.y, ymd.m - 1, ymd.d);
  const jsDay = dt.getDay();
  const mondayIndex = jsDay === 0 ? 6 : jsDay - 1;
  return addDays(ymd, -mondayIndex);
}

@Component({
  selector: 'app-admin-date-picker',
  imports: [NgTemplateOutlet],
  templateUrl: './admin-date-picker.html',
  styleUrl: './admin-date-picker.scss',
})
export class AdminDatePickerComponent {
  @Input({ required: true })
  set value(v: string) {
    if (v === this.valueSignal()) return;
    this.valueSignal.set(v);
    this.textValue.set(this.formatForDisplay(v));
    this.parseError.set(false);
  }
  get value(): string {
    return this.valueSignal();
  }

  @Input()
  set min(v: string | null) {
    this.minSignal.set(v);
  }
  get min(): string | null {
    return this.minSignal();
  }

  @Input()
  set max(v: string | null) {
    this.maxSignal.set(v);
  }
  get max(): string | null {
    return this.maxSignal();
  }

  @Input() disabled = false;
  @Input() invalid = false;
  @Input() ariaLabel?: string;
  @Input() labelledBy?: string;

  @Output() readonly valueChange = new EventEmitter<string>();
  @Output() readonly invalidChange = new EventEmitter<boolean>();

  @ViewChild('textInput') private readonly textInputRef?: ElementRef<HTMLInputElement>;
  @ViewChild('panel') private readonly panelRef?: ElementRef<HTMLElement>;
  @ViewChild('grid') private readonly gridRef?: ElementRef<HTMLElement>;

  private readonly elementRef = inject(ElementRef<HTMLElement>);

  private readonly valueSignal = signal('');
  private readonly minSignal = signal<string | null>(null);
  private readonly maxSignal = signal<string | null>(null);

  protected readonly uid = `app-admin-date-picker-${nextDatePickerId++}`;
  protected readonly panelId = `${this.uid}-panel`;

  protected readonly open = signal(false);
  protected readonly textValue = signal('');
  protected readonly parseError = signal(false);
  protected readonly openUpward = signal(false);
  protected readonly panelStyle = signal<Record<string, string>>({});
  protected readonly viewportWidth = signal(typeof window !== 'undefined' ? window.innerWidth : 1280);
  protected readonly isMobile = computed(() => this.viewportWidth() < MOBILE_BREAKPOINT);
  protected readonly monthPickerOpen = signal(false);
  protected readonly monthHeaderText = signal('');
  protected readonly keyboardNav = signal(false);

  protected readonly viewYear = signal(todayYmd().y);
  protected readonly viewMonth = signal(todayYmd().m);
  protected readonly focused = signal<Ymd>(todayYmd());

  protected readonly weekdayLabels = WEEKDAY_LABELS;

  protected readonly monthLabel = computed(() => `${MONTH_NAMES[this.viewMonth() - 1]} ${this.viewYear()}`);

  protected readonly monthOptions = MONTH_NAMES.map((name, i) => ({ name, index: i + 1 }));

  protected readonly weeks = computed(() => this.buildWeeks());

  protected get fieldId(): string {
    return `${this.uid}-input`;
  }

  private parseBound(value: string | null): Ymd | null {
    return value ? parseIso(value) : null;
  }

  private isDisabledDay(ymd: Ymd): boolean {
    const min = this.parseBound(this.min);
    const max = this.parseBound(this.max);
    if (min && compareYmd(ymd, min) < 0) return true;
    if (max && compareYmd(ymd, max) > 0) return true;
    return false;
  }

  private formatForDisplay(iso: string): string {
    const ymd = parseIso(iso);
    return ymd ? toDisplay(ymd) : '';
  }

  private buildWeeks(): DayCell[][] {
    const viewYear = this.viewYear();
    const viewMonth = this.viewMonth();
    const first: Ymd = { y: viewYear, m: viewMonth, d: 1 };
    const gridStart = startOfWeek(first);
    const lastDay = daysInMonth(viewYear, viewMonth);
    const last: Ymd = { y: viewYear, m: viewMonth, d: lastDay };
    const lastWeekStart = startOfWeek(last);
    const gridEnd = addDays(lastWeekStart, 6);

    const selected = parseIso(this.valueSignal());
    const today = todayYmd();
    const weeks: DayCell[][] = [];
    let cursor = gridStart;
    let week: DayCell[] = [];

    while (compareYmd(cursor, gridEnd) <= 0) {
      week.push({
        ymd: cursor,
        inCurrentMonth: cursor.m === viewMonth && cursor.y === viewYear,
        disabled: this.isDisabledDay(cursor),
        isToday: compareYmd(cursor, today) === 0,
        isSelected: selected !== null && compareYmd(cursor, selected) === 0,
      });
      if (week.length === 7) {
        weeks.push(week);
        week = [];
      }
      cursor = addDays(cursor, 1);
    }

    return weeks;
  }

  protected dayId(ymd: Ymd): string {
    return `${this.uid}-day-${ymd.y}-${ymd.m}-${ymd.d}`;
  }

  protected isFocused(ymd: Ymd): boolean {
    return compareYmd(ymd, this.focused()) === 0;
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.elementRef.nativeElement.contains(event.target as Node)) {
      this.close(false);
    }
  }

  @HostListener('window:scroll')
  protected onWindowScroll(): void {
    if (this.open()) this.close(false);
  }

  @HostListener('window:resize')
  protected onWindowResize(): void {
    this.viewportWidth.set(window.innerWidth);
    if (this.open()) this.close(false);
  }

  protected onFocus(): void {
    this.parseError.set(false);
  }

  protected onInputClick(): void {
    if (!this.disabled && !this.open()) {
      this.openPanel(false);
    }
  }

  protected onCalendarBtnMouseDown(event: MouseEvent): void {
    event.preventDefault();
    if (this.disabled) return;
    if (this.open()) {
      this.close(true);
    } else {
      this.openPanel(true);
    }
  }

  protected onTextInput(event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.textValue.set(raw);
    this.parseError.set(false);
  }

  protected onInputKeydown(event: KeyboardEvent): void {
    if (this.disabled) return;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (this.open()) {
          this.gridRef?.nativeElement.focus();
        } else {
          this.openPanel(true);
        }
        break;
      case 'Enter':
        event.preventDefault();
        this.commitTyped();
        break;
      case 'Escape':
        if (this.open()) {
          event.preventDefault();
          this.close(true);
        }
        break;
    }
  }

  protected onBlur(): void {
    setTimeout(() => {
      if (document.activeElement && this.panelRef?.nativeElement.contains(document.activeElement)) {
        return;
      }
      this.commitTyped();
    });
  }

  private commitTyped(): void {
    const raw = this.textValue().trim();
    if (!raw) {
      this.setValueAndEmit('');
      this.parseError.set(false);
      this.invalidChange.emit(false);
      return;
    }

    const parsed = parseTyped(raw);
    if (!parsed) {
      this.parseError.set(true);
      this.invalidChange.emit(true);
      return;
    }

    this.parseError.set(false);
    this.invalidChange.emit(false);
    this.setValueAndEmit(toIso(parsed));
  }

  private setValueAndEmit(iso: string): void {
    this.valueSignal.set(iso);
    this.textValue.set(this.formatForDisplay(iso));
    this.valueChange.emit(iso);
  }

  protected openPanel(focusGrid: boolean): void {
    if (this.disabled) return;
    const current = parseIso(this.valueSignal()) ?? todayYmd();
    this.viewYear.set(current.y);
    this.viewMonth.set(current.m);
    this.focused.set(current);
    this.monthPickerOpen.set(false);
    this.keyboardNav.set(false);
    this.announceMonth();

    if (!this.isMobile()) {
      this.computePosition();
    }

    this.open.set(true);
    if (focusGrid) {
      setTimeout(() => this.gridRef?.nativeElement.focus());
    }
  }

  protected close(refocusTrigger: boolean): void {
    this.open.set(false);
    this.monthPickerOpen.set(false);
    if (refocusTrigger) {
      this.textInputRef?.nativeElement.focus();
    }
  }

  private computePosition(): void {
    const trigger = this.elementRef.nativeElement.querySelector('.date-trigger-wrap');
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const estimatedHeight = 360;
    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;
    const upward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
    this.openUpward.set(upward);

    const style: Record<string, string> = {
      position: 'fixed',
      left: `${rect.left}px`,
      minWidth: `${rect.width}px`,
      width: '300px',
    };
    if (upward) {
      style['bottom'] = `${viewportHeight - rect.top + 6}px`;
      style['maxHeight'] = `${Math.max(240, spaceAbove - 16)}px`;
    } else {
      style['top'] = `${rect.bottom + 6}px`;
      style['maxHeight'] = `${Math.max(240, spaceBelow - 16)}px`;
    }
    this.panelStyle.set(style);
  }

  protected goToPrevMonth(): void {
    const next = addMonths({ y: this.viewYear(), m: this.viewMonth(), d: 1 }, -1);
    this.viewYear.set(next.y);
    this.viewMonth.set(next.m);
    this.announceMonth();
  }

  protected goToNextMonth(): void {
    const next = addMonths({ y: this.viewYear(), m: this.viewMonth(), d: 1 }, 1);
    this.viewYear.set(next.y);
    this.viewMonth.set(next.m);
    this.announceMonth();
  }

  protected toggleMonthPicker(): void {
    this.monthPickerOpen.update((v) => !v);
  }

  protected goToPrevYear(): void {
    this.viewYear.update((y) => y - 1);
  }

  protected goToNextYear(): void {
    this.viewYear.update((y) => y + 1);
  }

  protected pickMonth(index: number): void {
    this.viewMonth.set(index);
    this.monthPickerOpen.set(false);
    this.announceMonth();
    setTimeout(() => this.gridRef?.nativeElement.focus());
  }

  private announceMonth(): void {
    this.monthHeaderText.set(this.monthLabel());
  }

  protected selectDay(cell: DayCell): void {
    if (cell.disabled) return;
    this.focused.set(cell.ymd);
    this.setValueAndEmit(toIso(cell.ymd));
    this.parseError.set(false);
    this.invalidChange.emit(false);
    this.close(true);
  }

  protected selectToday(): void {
    const today = todayYmd();
    if (this.isDisabledDay(today)) return;
    this.setValueAndEmit(toIso(today));
    this.parseError.set(false);
    this.invalidChange.emit(false);
    this.close(true);
  }

  protected isTodayDisabled(): boolean {
    return this.isDisabledDay(todayYmd());
  }

  protected clearValue(): void {
    this.setValueAndEmit('');
    this.parseError.set(false);
    this.invalidChange.emit(false);
    this.close(true);
  }

  protected onGridKeydown(event: KeyboardEvent): void {
    const focused = this.focused();
    let next: Ymd | null = null;
    switch (event.key) {
      case 'ArrowRight':
        next = addDays(focused, 1);
        break;
      case 'ArrowLeft':
        next = addDays(focused, -1);
        break;
      case 'ArrowDown':
        next = addDays(focused, 7);
        break;
      case 'ArrowUp':
        next = addDays(focused, -7);
        break;
      case 'PageDown':
        next = addMonths(focused, 1);
        break;
      case 'PageUp':
        next = addMonths(focused, -1);
        break;
      case 'Home':
        next = startOfWeek(focused);
        break;
      case 'End':
        next = addDays(startOfWeek(focused), 6);
        break;
      case 'Enter':
      case ' ': {
        event.preventDefault();
        const cell = this.cellFor(focused);
        if (cell) this.selectDay(cell);
        return;
      }
      case 'Escape':
        event.preventDefault();
        this.close(true);
        return;
      default:
        return;
    }

    event.preventDefault();
    this.keyboardNav.set(true);
    this.focused.set(next);
    if (next.y !== this.viewYear() || next.m !== this.viewMonth()) {
      this.viewYear.set(next.y);
      this.viewMonth.set(next.m);
      this.announceMonth();
    }
  }

  private cellFor(ymd: Ymd): DayCell | null {
    for (const week of this.weeks()) {
      for (const cell of week) {
        if (compareYmd(cell.ymd, ymd) === 0) return cell;
      }
    }
    return null;
  }

  protected hasParseError(): boolean {
    return this.parseError();
  }
}
