import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, ViewChild, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink, UrlTree } from '@angular/router';
import { Subscription } from 'rxjs';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { AdminMessagesService } from '../../core/admin-messages.service';
import { formatMessageDate } from '../../core/message-labels';
import { AdminMessageDetail } from '../../core/models';
import { EMAIL_SENDING_TEXT } from '../../core/order-labels';
import { AdminConfirmDialogComponent } from '../../shared/admin-confirm-dialog/admin-confirm-dialog';

type LoadState = 'loading' | 'error' | 'not-found' | 'ready';
type BusyAction = 'unread' | 'delete' | null;

const LIST_PATH = '/admin/poruke';
const RETURN_TO_PATTERN = /^\/admin\/poruke(\?[^#]*)?$/;
const EMAIL_POLL_MS = 3000;

@Component({
  selector: 'app-admin-message-detail-page',
  imports: [RouterLink, AdminConfirmDialogComponent],
  templateUrl: './admin-message-detail-page.html',
  styleUrl: './admin-message-detail-page.scss',
})
export class AdminMessageDetailPageComponent {
  @ViewChild(AdminConfirmDialogComponent) private readonly confirmDialog?: AdminConfirmDialogComponent;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly messagesService = inject(AdminMessagesService);
  private readonly toastService = inject(ToastService);
  private readonly document = inject(DOCUMENT);

  protected readonly formatDate = formatMessageDate;
  protected readonly sendingText = EMAIL_SENDING_TEXT;
  protected readonly state = signal<LoadState>('loading');
  protected readonly message = signal<AdminMessageDetail | null>(null);
  protected readonly busy = signal<BusyAction>(null);

  private readonly returnTo = signal(LIST_PATH);
  private currentId = 0;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private pollRequest: Subscription | null = null;

  private readonly emailSending = computed(() => this.message()?.emailState === 'sending');

  protected readonly backTree = computed<UrlTree>(() => this.router.parseUrl(this.returnTo()));

  protected readonly telHref = computed(() => {
    const phone = this.message()?.phone;
    if (!phone) return null;
    const digits = phone.replace(/[^\d+]/g, '');
    return digits ? `tel:${digits}` : null;
  });

  protected readonly mailHref = computed(() => {
    const m = this.message();
    if (!m?.email) return null;
    const address = encodeURIComponent(m.email).replace(/%40/g, '@');
    const subject = encodeURIComponent(`Re: ${m.topic} – Vetcare`);
    return `mailto:${address}?subject=${subject}`;
  });

  constructor() {
    effect(() => {
      if (this.emailSending()) {
        this.schedulePoll();
      } else {
        this.stopPoll();
      }
    });

    const onVisibilityChange = () => {
      this.stopPoll();
      if (!this.document.hidden && this.emailSending()) this.pollEmail();
    };
    this.document.addEventListener('visibilitychange', onVisibilityChange);
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('visibilitychange', onVisibilityChange);
      this.stopPoll();
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const candidate = params.get('returnTo');
      this.returnTo.set(candidate && RETURN_TO_PATTERN.test(candidate) ? candidate : LIST_PATH);
    });

    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const raw = params.get('id') ?? '';
      const id = /^\d{1,9}$/.test(raw) ? Number(raw) : 0;
      this.currentId = id;
      if (id < 1) {
        this.message.set(null);
        this.state.set('not-found');
        return;
      }
      this.load();
    });
  }

  protected load(): void {
    const id = this.currentId;
    this.stopPoll();
    this.state.set('loading');

    this.messagesService.getMessage(id).subscribe({
      next: (message) => {
        if (id !== this.currentId) return;
        this.message.set(message);
        this.state.set('ready');
        if (!message.isRead) {
          this.markReadSilently(id);
        }
      },
      error: (error: unknown) => {
        if (id !== this.currentId) return;
        this.message.set(null);
        this.state.set(error instanceof HttpErrorResponse && error.status === 404 ? 'not-found' : 'error');
      },
    });
  }

  protected markUnread(): void {
    const m = this.message();
    if (!m || this.busy()) return;
    this.busy.set('unread');

    this.messagesService.markUnread(m.id).subscribe({
      next: () => {
        this.busy.set(null);
        this.toastService.success('Poruka je označena kao nepročitana.');
        this.router.navigateByUrl(this.backTree());
      },
      error: (error: unknown) => {
        this.busy.set(null);
        this.handleMutationError(error, 'Greška pri označavanju poruke. Pokušajte ponovo.');
      },
    });
  }

  protected askDelete(): void {
    if (!this.message() || this.busy()) return;
    this.confirmDialog?.open();
  }

  protected confirmDelete(): void {
    const m = this.message();
    if (!m || this.busy()) return;
    this.busy.set('delete');

    this.messagesService.deleteMessage(m.id).subscribe({
      next: () => {
        this.busy.set(null);
        this.confirmDialog?.close();
        this.toastService.success('Poruka je obrisana.');
        this.router.navigateByUrl(this.backTree());
      },
      error: (error: unknown) => {
        this.busy.set(null);
        this.confirmDialog?.close();
        this.handleMutationError(error, 'Greška pri brisanju. Pokušajte ponovo.');
      },
    });
  }

  private schedulePoll(): void {
    if (this.pollTimer !== null || this.pollRequest || this.document.hidden) return;
    this.pollTimer = setTimeout(() => {
      this.pollTimer = null;
      this.pollEmail();
    }, EMAIL_POLL_MS);
  }

  private pollEmail(): void {
    const id = this.currentId;
    if (this.pollRequest || this.document.hidden || !this.emailSending()) return;

    this.pollRequest = this.messagesService.getMessage(id).subscribe({
      next: (fresh) => {
        this.pollRequest = null;
        if (id !== this.currentId) return;
        this.message.update((m) =>
          m?.id === fresh.id
            ? { ...m, emailSentAt: fresh.emailSentAt, emailError: fresh.emailError, emailState: fresh.emailState }
            : m,
        );
        if (this.emailSending()) this.schedulePoll();
      },
      error: (error: unknown) => {
        this.pollRequest = null;
        if (id !== this.currentId || !(error instanceof HttpErrorResponse)) return;
        if (error.status === 404) {
          this.toastService.error('Poruka više ne postoji.');
          this.router.navigateByUrl(this.backTree());
          return;
        }
        if (error.status !== 401) this.schedulePoll();
      },
    });
  }

  private stopPoll(): void {
    if (this.pollTimer !== null) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    this.pollRequest?.unsubscribe();
    this.pollRequest = null;
  }

  private markReadSilently(id: number): void {
    this.messagesService.markRead(id).subscribe({
      next: (res) => {
        if (id !== this.currentId) return;
        this.message.update((m) => (m ? { ...m, isRead: res.isRead } : m));
      },
      error: () => {
      },
    });
  }

  private handleMutationError(error: unknown, fallback: string): void {
    if (error instanceof HttpErrorResponse && error.status === 404) {
      this.toastService.error('Poruka više ne postoji.');
      this.router.navigateByUrl(this.backTree());
      return;
    }
    if (error instanceof HttpErrorResponse && error.status === 401) return;
    this.toastService.error(fallback);
  }
}
