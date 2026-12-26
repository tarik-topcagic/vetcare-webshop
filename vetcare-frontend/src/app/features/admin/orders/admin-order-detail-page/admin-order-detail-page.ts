import { HttpErrorResponse } from '@angular/common/http';
import { Component, ViewChild, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink, UrlTree } from '@angular/router';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { AdminOrderDetail, AdminOrderEmails } from '../../core/admin-orders.models';
import { AdminOrdersService } from '../../core/admin-orders.service';
import { formatMessageDate } from '../../core/message-labels';
import { ORDER_STATUSES, OrderStatus } from '../../core/order-labels';
import { AdminConfirmDialogComponent } from '../../shared/admin-confirm-dialog/admin-confirm-dialog';
import { OrderEmailsComponent } from '../order-emails/order-emails';
import { OrderLinesComponent } from '../order-lines/order-lines';
import { OrderStatusChipComponent } from '../order-status-chip/order-status-chip';

type LoadState = 'loading' | 'error' | 'not-found' | 'ready';
type BusyAction = 'status' | 'delete' | null;

const LIST_PATH = '/admin/narudzbe';
const RETURN_TO_PATTERN = /^\/admin\/narudzbe(\?[^#]*)?$/;

@Component({
  selector: 'app-admin-order-detail-page',
  imports: [RouterLink, AdminConfirmDialogComponent, OrderStatusChipComponent, OrderLinesComponent, OrderEmailsComponent],
  templateUrl: './admin-order-detail-page.html',
  styleUrl: './admin-order-detail-page.scss',
})
export class AdminOrderDetailPageComponent {
  @ViewChild('cancelDialog') private readonly cancelDialog?: AdminConfirmDialogComponent;
  @ViewChild('deleteDialog') private readonly deleteDialog?: AdminConfirmDialogComponent;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly ordersService = inject(AdminOrdersService);
  private readonly toastService = inject(ToastService);

  protected readonly formatDate = formatMessageDate;
  protected readonly statuses = ORDER_STATUSES;
  protected readonly state = signal<LoadState>('loading');
  protected readonly order = signal<AdminOrderDetail | null>(null);
  protected readonly busy = signal<BusyAction>(null);
  protected readonly pendingStatus = signal<OrderStatus | null>(null);

  private readonly returnTo = signal(LIST_PATH);
  private currentId = 0;

  protected readonly backTree = computed<UrlTree>(() => this.router.parseUrl(this.returnTo()));

  protected readonly telHref = computed(() => {
    const digits = this.order()?.customerPhone.replace(/[^\d+]/g, '') ?? '';
    return digits ? `tel:${digits}` : null;
  });

  protected readonly mailHref = computed(() => {
    const o = this.order();
    if (!o?.customerEmail) return null;
    const address = encodeURIComponent(o.customerEmail).replace(/%40/g, '@');
    const subject = encodeURIComponent(`Narudžba ${o.orderNumber} – VetCare`);
    return `mailto:${address}?subject=${subject}`;
  });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const candidate = params.get('returnTo');
      this.returnTo.set(candidate && RETURN_TO_PATTERN.test(candidate) ? candidate : LIST_PATH);
    });

    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const raw = params.get('id') ?? '';
      const id = /^\d{1,9}$/.test(raw) ? Number(raw) : 0;
      this.currentId = id;
      if (id < 1) {
        this.order.set(null);
        this.state.set('not-found');
        return;
      }
      this.load();
    });
  }

  protected load(): void {
    const id = this.currentId;
    this.state.set('loading');

    this.ordersService.getOrder(id).subscribe({
      next: (order) => {
        if (id !== this.currentId) return;
        this.order.set(order);
        this.state.set('ready');
      },
      error: (error: unknown) => {
        if (id !== this.currentId) return;
        this.order.set(null);
        this.state.set(error instanceof HttpErrorResponse && error.status === 404 ? 'not-found' : 'error');
      },
    });
  }

  protected chooseStatus(status: OrderStatus): void {
    const o = this.order();
    if (!o || this.busy() || o.status === status) return;
    if (status === 'Otkazana') {
      this.pendingStatus.set(status);
      this.cancelDialog?.open();
      return;
    }
    this.applyStatus(status);
  }

  protected confirmCancel(): void {
    const status = this.pendingStatus();
    if (status) this.applyStatus(status);
  }

  protected askDelete(): void {
    if (!this.order() || this.busy()) return;
    this.deleteDialog?.open();
  }

  protected confirmDelete(): void {
    const o = this.order();
    if (!o || this.busy()) return;
    this.busy.set('delete');

    this.ordersService.deleteOrder(o.id).subscribe({
      next: () => {
        this.busy.set(null);
        this.deleteDialog?.close();
        this.toastService.success('Narudžba je obrisana.');
        this.router.navigateByUrl(this.backTree());
      },
      error: (error: unknown) => {
        this.busy.set(null);
        this.deleteDialog?.close();
        this.handleMutationError(error, 'Greška pri brisanju. Pokušajte ponovo.');
      },
    });
  }

  protected onEmailsChange(emails: AdminOrderEmails): void {
    this.order.update((o) => (o ? { ...o, emails } : o));
  }

  protected onMissing(): void {
    this.toastService.error('Narudžba više ne postoji.');
    this.router.navigateByUrl(this.backTree());
  }

  private applyStatus(status: OrderStatus): void {
    const o = this.order();
    if (!o || this.busy()) return;
    this.busy.set('status');

    this.ordersService.setStatus(o.id, status).subscribe({
      next: (res) => {
        this.busy.set(null);
        this.pendingStatus.set(null);
        this.cancelDialog?.close();
        this.order.update((current) =>
          current ? { ...current, status: res.status, statusChangedAt: res.statusChangedAt } : current,
        );
        this.toastService.success('Status je promijenjen.');
      },
      error: (error: unknown) => {
        this.busy.set(null);
        this.pendingStatus.set(null);
        this.cancelDialog?.close();
        this.handleMutationError(error, 'Greška pri promjeni statusa. Pokušajte ponovo.');
      },
    });
  }

  private handleMutationError(error: unknown, fallback: string): void {
    if (error instanceof HttpErrorResponse && error.status === 404) {
      this.onMissing();
      return;
    }
    if (error instanceof HttpErrorResponse && error.status === 401) return;
    this.toastService.error(fallback);
  }
}
