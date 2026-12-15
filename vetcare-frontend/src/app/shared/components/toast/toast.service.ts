import { Injectable, signal } from '@angular/core';
import { ToastItem, ToastOptions, ToastType } from './toast.model';

const DEFAULT_TITLES: Record<ToastType, string> = {
  success: 'Uspješno!',
  error: 'Greška!',
  info: 'Obavijest!',
  warning: 'Upozorenje!',
};

const DEFAULT_DURATIONS: Record<ToastType, number> = {
  success: 4000,
  error: 8000,
  info: 5000,
  warning: 6000,
};

const MAX_TOASTS = 3;

let nextId = 0;

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly toastsSignal = signal<ToastItem[]>([]);
  readonly toasts = this.toastsSignal.asReadonly();

  success(message: string, options?: ToastOptions): void {
    this.show('success', message, options);
  }

  error(message: string, options?: ToastOptions): void {
    this.show('error', message, options);
  }

  info(message: string, options?: ToastOptions): void {
    this.show('info', message, options);
  }

  warning(message: string, options?: ToastOptions): void {
    this.show('warning', message, options);
  }

  dismiss(id: string): void {
    this.toastsSignal.update((list) => list.filter((t) => t.id !== id));
  }

  private show(type: ToastType, message: string, options?: ToastOptions): void {
    const title = options?.title ?? DEFAULT_TITLES[type];
    const duration = options?.duration !== undefined ? options.duration : DEFAULT_DURATIONS[type];

    this.toastsSignal.update((list) => {
      const mergeIndex = options?.id
        ? list.findIndex((t) => t.id === options.id)
        : list.length > 0 &&
            list[list.length - 1].type === type &&
            list[list.length - 1].title === title &&
            list[list.length - 1].message === message
          ? list.length - 1
          : -1;

      if (mergeIndex !== -1) {
        const next = [...list];
        next[mergeIndex] = {
          ...next[mergeIndex],
          title,
          message,
          action: options?.action,
          duration,
          position: options?.position,
          createdAt: Date.now(),
        };
        return next;
      }

      const id = options?.id ?? `toast-${++nextId}`;
      const item: ToastItem = {
        id,
        type,
        title,
        message,
        action: options?.action,
        duration,
        position: options?.position,
        createdAt: Date.now(),
      };
      const next = [...list, item];
      return next.length > MAX_TOASTS ? next.slice(next.length - MAX_TOASTS) : next;
    });
  }
}
