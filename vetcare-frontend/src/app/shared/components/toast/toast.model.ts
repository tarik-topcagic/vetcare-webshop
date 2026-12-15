export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastActionConfig {
  label: string;
  routerLink?: string | unknown[];
  onClick?: () => void;
}

export type ToastPosition = 'top-right' | 'top';

export interface ToastOptions {
  title?: string;
  duration?: number | null;
  action?: ToastActionConfig;
  id?: string;
  position?: ToastPosition;
}

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message: string;
  action?: ToastActionConfig;
  duration: number | null;
  position?: ToastPosition;
  createdAt: number;
}
