import { Component, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { formatMessageDate } from '../../core/message-labels';
import { AdminMessageListItem } from '../../core/models';
import { EMAIL_SENDING_TEXT } from '../../core/order-labels';

@Component({
  selector: 'app-admin-message-list',
  imports: [RouterLink],
  templateUrl: './admin-message-list.html',
  styleUrl: './admin-message-list.scss',
})
export class AdminMessageListComponent {
  private readonly router = inject(Router);

  readonly items = input.required<AdminMessageListItem[]>();
  readonly returnTo = input.required<string>();

  protected readonly formatDate = formatMessageDate;

  protected onRowClick(event: MouseEvent, item: AdminMessageListItem): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('a, button')) return;
    if (window.getSelection()?.toString()) return;
    this.router.navigate(['/admin/poruke', item.id], { queryParams: { returnTo: this.returnTo() } });
  }

  protected emailStatusText(item: AdminMessageListItem): string {
    if (item.emailSent) return 'Poslan';
    if (item.emailState === 'sending') return EMAIL_SENDING_TEXT;
    if (item.emailFailed) return 'Greška';
    return 'Nije poslan';
  }

  protected emailStatusTitle(item: AdminMessageListItem): string {
    if (item.emailSent) return 'Obavijest e-mailom je poslana';
    if (item.emailState === 'sending') return 'Obavijest e-mailom se još šalje';
    if (item.emailFailed) return 'Slanje obavijesti e-mailom nije uspjelo';
    return 'Obavijest e-mailom nije poslana';
  }

  protected emailStatusClass(item: AdminMessageListItem): string {
    if (item.emailSent) return 'status-ok';
    if (item.emailState === 'sending') return 'status-none';
    if (item.emailFailed) return 'status-bad';
    return 'status-none';
  }
}
