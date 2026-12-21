import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, ViewChild, computed, inject, signal } from '@angular/core';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { CONTACT_PHONE_DISPLAY, CONTACT_PHONE_HREF } from '../../../shared/data/contact';
import {
  CONTACT_TOPICS,
  ContactErrors,
  ContactField,
  ContactRequest,
  ContactValues,
  EMAIL_MAX,
  MESSAGE_MAX,
  NAME_MAX,
  PHONE_MAX,
  normalizeContact,
  validateContact,
} from '../contact-form.model';
import { PhoneInputDirective } from '../phone-input/phone-input';
import { TopicSelectComponent } from '../topic-select/topic-select';

const FIELD_ORDER: readonly ContactField[] = ['name', 'email', 'phone', 'topic', 'message'];

const EMPTY_VALUES: ContactValues = { name: '', email: '', phone: '', topic: '', message: '' };

@Component({
  selector: 'app-contact-form',
  imports: [TopicSelectComponent, PhoneInputDirective],
  templateUrl: './contact-form.html',
  styleUrl: './contact-form.scss',
})
export class ContactFormComponent {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);

  @ViewChild(TopicSelectComponent) private readonly topicSelect?: TopicSelectComponent;
  @ViewChild('successPanel') private readonly successPanel?: ElementRef<HTMLElement>;

  protected readonly topics = CONTACT_TOPICS;
  protected readonly phoneDisplay = CONTACT_PHONE_DISPLAY;
  protected readonly phoneHref = CONTACT_PHONE_HREF;
  protected readonly limits = { name: NAME_MAX, email: EMAIL_MAX, phone: PHONE_MAX, message: MESSAGE_MAX };

  protected readonly values = signal<ContactValues>({ ...EMPTY_VALUES });
  protected readonly website = signal('');
  protected readonly touched = signal<Partial<Record<ContactField, boolean>>>({});
  protected readonly submitted = signal(false);
  protected readonly serverErrors = signal<ContactErrors>({});
  protected readonly sending = signal(false);
  protected readonly sent = signal(false);

  protected readonly clientErrors = computed(() => validateContact(this.values()));
  protected readonly messageLength = computed(() => this.values().message.length);

  private startedAt = performance.now();

  protected error(key: ContactField): string | null {
    const server = this.serverErrors()[key];
    if (server) return server;
    const client = this.clientErrors()[key];
    if (!client) return null;
    if (this.submitted()) return client;
    return this.touched()[key] ? client : null;
  }

  protected invalid(key: ContactField): 'true' | null {
    return this.error(key) ? 'true' : null;
  }

  protected describedBy(key: ContactField, ...extra: string[]): string | null {
    const ids = this.error(key) ? [`contact-${key}-error`, ...extra] : extra;
    return ids.length > 0 ? ids.join(' ') : null;
  }

  protected onInput(key: ContactField, event: Event): void {
    this.setValue(key, (event.target as HTMLInputElement | HTMLTextAreaElement).value);
  }

  protected setValue(key: ContactField, value: string): void {
    this.values.update((v) => ({ ...v, [key]: value }));
    if (this.serverErrors()[key]) {
      this.serverErrors.update((e) => {
        const next = { ...e };
        delete next[key];
        return next;
      });
    }
  }

  protected onWebsiteInput(event: Event): void {
    this.website.set((event.target as HTMLInputElement).value);
  }

  protected touch(key: ContactField): void {
    if (!this.touched()[key]) {
      this.touched.update((t) => ({ ...t, [key]: true }));
    }
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.sending()) return;

    this.submitted.set(true);
    this.serverErrors.set({});

    const errors = this.clientErrors();
    if (this.focusFirstInvalid(errors)) return;

    const payload: ContactRequest = {
      ...normalizeContact(this.values()),
      website: this.website(),
      elapsedMs: Math.round(performance.now() - this.startedAt),
    };

    this.sending.set(true);
    this.http.post('/api/contact', payload).subscribe({
      next: () => {
        this.sending.set(false);
        this.sent.set(true);
        setTimeout(() => this.successPanel?.nativeElement.focus());
      },
      error: (err: HttpErrorResponse) => {
        this.sending.set(false);
        this.handleError(err);
      },
    });
  }

  protected startOver(): void {
    this.values.set({ ...EMPTY_VALUES });
    this.website.set('');
    this.touched.set({});
    this.submitted.set(false);
    this.serverErrors.set({});
    this.sent.set(false);
    this.startedAt = performance.now();
    setTimeout(() => this.focusField('name'));
  }

  private handleError(err: HttpErrorResponse): void {
    const fieldErrors = err.status === 400 ? err.error?.errors : null;
    if (fieldErrors && typeof fieldErrors === 'object') {
      const mapped: ContactErrors = {};
      for (const [key, list] of Object.entries(fieldErrors as Record<string, string[]>)) {
        if (Array.isArray(list) && list.length > 0) mapped[key as ContactField] = list[0];
      }
      this.serverErrors.set(mapped);
      this.focusFirstInvalid(mapped);
      return;
    }

    const call = `nazovite apoteku na ${this.phoneDisplay}`;
    let message: string;
    if (err.status === 429) {
      message = `Poslali ste previše poruka u kratkom vremenu. Pokušajte ponovo kasnije ili ${call}.`;
    } else if (err.status === 0) {
      message = `Nema veze sa serverom. Provjerite internet vezu i pokušajte ponovo ili ${call}.`;
    } else {
      message = `Došlo je do greške pri slanju. Pokušajte ponovo za nekoliko minuta ili ${call}.`;
    }

    this.toast.error(message, {
      title: 'Poruka nije poslana',
      id: 'contact-send-error',
      action: { label: 'Nazovi apoteku', onClick: () => window.location.assign(this.phoneHref) },
    });
  }

  private focusFirstInvalid(errors: ContactErrors): boolean {
    const first = FIELD_ORDER.find((key) => errors[key]);
    if (!first) return false;
    this.focusField(first);
    return true;
  }

  private focusField(key: ContactField): void {
    if (key === 'topic') {
      this.topicSelect?.focus();
      return;
    }
    this.host.nativeElement.querySelector<HTMLElement>(`#contact-${key}`)?.focus();
  }
}
