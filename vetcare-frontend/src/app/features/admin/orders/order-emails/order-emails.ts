import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { AdminOrderEmails } from '../../core/admin-orders.models';
import { AdminOrdersService } from '../../core/admin-orders.service';
import { formatMessageDate } from '../../core/message-labels';

interface EmailRow {
  label: string;
  sentAt: string | null;
  error: string | null;
  inProgress: boolean;
}

@Component({
  selector: 'app-order-emails',
  templateUrl: './order-emails.html',
  styleUrl: './order-emails.scss',
})
export class OrderEmailsComponent {
  private readonly ordersService = inject(AdminOrdersService);
  private readonly toastService = inject(ToastService);

  readonly orderId = input.required<number>();
  readonly emails = input.required<AdminOrderEmails>();
  readonly emailsChange = output<AdminOrderEmails>();
  readonly missing = output<void>();

  protected readonly formatDate = formatMessageDate;
  protected readonly sending = signal(false);

  protected readonly rows = computed<EmailRow[]>(() => {
    const e = this.emails();
    return [
      {
        label: 'Potvrda kupcu',
        sentAt: e.customerEmailSentAt,
        error: e.customerEmailError,
        inProgress: !e.customerEmailSentAt && e.customerEmailSending,
      },
      {
        label: 'Obavijest apoteci',
        sentAt: e.ownerEmailSentAt,
        error: e.ownerEmailError,
        inProgress: !e.ownerEmailSentAt && e.ownerEmailSending,
      },
    ];
  });

  protected readonly customerMissing = computed(
    () => !this.emails().customerEmailSentAt && !this.emails().customerEmailSending,
  );
  protected readonly inProgress = computed(() => this.rows().some((row) => row.inProgress));
  protected readonly canResend = computed(() => !this.inProgress() && this.rows().some((row) => !row.sentAt));

  protected resend(): void {
    if (this.sending() || !this.canResend()) return;
    this.sending.set(true);

    this.ordersService.resendEmails(this.orderId()).subscribe({
      next: (res) => {
        this.sending.set(false);
        this.emailsChange.emit(res.emails);
        const ownerOk = !res.ownerAttempted || !!res.emails.ownerEmailSentAt;
        const customerOk = !res.customerAttempted || !!res.emails.customerEmailSentAt;
        if (ownerOk && customerOk) {
          this.toastService.success(
            res.ownerAttempted && res.customerAttempted ? 'E-mailovi su poslani.' : 'E-mail je poslan.',
          );
        } else {
          this.toastService.warning('E-mail nije poslan. Pokušajte kasnije ili kontaktirajte kupca telefonom.', {
            duration: 8000,
          });
        }
      },
      error: (error: unknown) => {
        this.sending.set(false);
        if (!(error instanceof HttpErrorResponse)) {
          this.toastService.error('Greška pri slanju. Pokušajte ponovo.');
          return;
        }
        if (error.status === 401) return;
        if (error.status === 404) {
          this.missing.emit();
          return;
        }
        const message = typeof error.error?.error === 'string' ? error.error.error : null;
        this.toastService.error(message ?? 'Greška pri slanju. Pokušajte ponovo.');
      },
    });
  }
}
