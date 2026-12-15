import { Component, ElementRef, HostListener, Input, OnDestroy, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ToastItem } from './toast.model';
import { ToastService } from './toast.service';

@Component({
  selector: 'app-toast',
  imports: [RouterLink],
  templateUrl: './toast.html',
  styleUrl: './toast.scss',
})
export class ToastComponent implements OnDestroy {
  private readonly toastService = inject(ToastService);
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  protected readonly appeared = signal(false);
  protected readonly leaving = signal(false);

  private data!: ToastItem;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private leaveTimer: ReturnType<typeof setTimeout> | null = null;
  private remaining = 0;
  private startedAt = 0;
  private paused = false;
  private hovered = false;
  private focused = false;

  @Input({ required: true })
  set toast(value: ToastItem) {
    this.data = value;
    this.restartTimer();
  }
  get toast(): ToastItem {
    return this.data;
  }

  constructor() {
    requestAnimationFrame(() => requestAnimationFrame(() => this.appeared.set(true)));
  }

  ngOnDestroy(): void {
    this.clearTimer();
    this.clearLeaveTimer();
  }

  protected get roleAttr(): string {
    return this.data.type === 'error' ? 'alert' : 'status';
  }

  protected close(): void {
    this.requestClose();
  }

  protected onActionClick(): void {
    this.data.action?.onClick?.();
    this.requestClose();
  }

  @HostListener('mouseenter')
  protected onMouseEnter(): void {
    this.hovered = true;
    this.pause();
  }

  @HostListener('mouseleave')
  protected onMouseLeave(): void {
    this.hovered = false;
    if (!this.focused) this.resume();
  }

  @HostListener('focusin')
  protected onFocusIn(): void {
    this.focused = true;
    this.pause();
  }

  @HostListener('focusout', ['$event'])
  protected onFocusOut(event: FocusEvent): void {
    const related = event.relatedTarget as Node | null;
    if (related && this.elementRef.nativeElement.contains(related)) return;
    this.focused = false;
    if (!this.hovered) this.resume();
  }

  private restartTimer(): void {
    this.clearTimer();
    this.clearLeaveTimer();
    this.leaving.set(false);
    this.paused = false;
    if (this.data.duration == null) return;
    this.remaining = this.data.duration;
    this.startTimer();
  }

  private startTimer(): void {
    if (this.paused || this.remaining <= 0) return;
    this.startedAt = Date.now();
    this.timer = setTimeout(() => this.requestClose(), this.remaining);
  }

  private clearTimer(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private clearLeaveTimer(): void {
    if (this.leaveTimer) {
      clearTimeout(this.leaveTimer);
      this.leaveTimer = null;
    }
  }

  private pause(): void {
    if (this.paused || this.data.duration == null) return;
    this.paused = true;
    this.clearTimer();
    this.remaining -= Date.now() - this.startedAt;
  }

  private resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.startTimer();
  }

  private requestClose(): void {
    this.clearTimer();
    this.leaving.set(true);
    this.leaveTimer = setTimeout(() => this.toastService.dismiss(this.data.id), this.reducedMotion ? 10 : 220);
  }
}
